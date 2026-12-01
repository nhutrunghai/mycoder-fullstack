import { performance } from 'node:perf_hooks'
import { Document, Filter, ObjectId } from 'mongodb'
import _ from 'lodash'
import databaseService from '~/configs/database.config'
import {
  JobModerationStatus,
  JobPromotionSource,
  JobPromotionStatus,
  JobPromotionType,
  JobStatus
} from '~/constants/enums'
import Job from '~/models/schema/client/jobs.schema'
import hybridJobSearchService from './hybrid-job-search.service'
import lexicalJobSearchService from './lexical-job-search.service'
import semanticJobSearchService from './semantic-job-search.service'
import { PublicJobListItem, SearchCandidate, SearchPublicJobsParams, SearchScorePreview } from './job-search.type'
import logger from '~/configs/logger.config.js'
import { buildVietnameseInsensitivePattern } from './location-pattern.util'

const MAX_PUBLIC_PAGE_CANDIDATES = 1000

export type PublicJobDetail = {
  job: {
    _id: ObjectId
    title: string
    description: string
    requirements: string
    benefits: string
    salary: Job['salary']
    location: string
    job_type: Job['job_type']
    level: Job['level']
    category_ids: ObjectId[]
    skills: string[]
    quantity: number
    expired_at: Date
    published_at?: Date
  }
  company: {
    _id: ObjectId
    company_name: string
    logo?: string
    website?: string
    address: string
    description?: string
  }
}

class PublicJobSearchService {
  async searchForPublicPage(params: SearchPublicJobsParams) {
    const normalized = {
      ...this.normalizeSearchParams(params),
      search_in: params.search_in || 'title',
      sort_by: params.sort_by || 'relevance'
    }
    if (
      normalized.search_in !== 'title' ||
      normalized.sort_by !== 'relevance' ||
      normalized.salary_band ||
      normalized.posted_within_days
    ) {
      return this.searchByMongoFilters(normalized)
    }

    const startedAt = performance.now()
    const lexicalStartedAt = performance.now()
    const candidateLimit = Math.min(MAX_PUBLIC_PAGE_CANDIDATES, Math.max(100, normalized.page * normalized.limit))
    const hits = await lexicalJobSearchService.search(normalized, candidateLimit)
    const lexicalElapsedMs = performance.now() - lexicalStartedAt

    const hydrateStartedAt = performance.now()
    const now = new Date()
    const activePromotions = await databaseService.jobPromotions
      .find({
        type: JobPromotionType.HOMEPAGE_FEATURED,
        status: JobPromotionStatus.ACTIVE,
        starts_at: { $lte: now },
        ends_at: { $gt: now }
      })
      .sort({ priority: -1, starts_at: -1 })
      .toArray()
    const candidateIds = [
      ...activePromotions.map((promotion) => String(promotion.job_id)),
      ...hits.map((item) => item.job_id)
    ]
    const candidateJobs = await this.hydratePublicJobsFromMongo(candidateIds, normalized)
    const promotionByJobId = new Map(activePromotions.map((promotion) => [String(promotion.job_id), promotion]))
    const candidateRankByJobId = new Map(hits.map((hit, index) => [hit.job_id, index]))
    const orderedJobs = candidateJobs
      .map((job) => ({
        ...job,
        promotion: promotionByJobId.get(String(job._id))
      }))
      .sort((left, right) => {
        const leftPromotion = left.promotion
        const rightPromotion = right.promotion
        if (leftPromotion && !rightPromotion) return -1
        if (!leftPromotion && rightPromotion) return 1
        if (leftPromotion && rightPromotion && leftPromotion.priority !== rightPromotion.priority) {
          return rightPromotion.priority - leftPromotion.priority
        }
        return (
          (candidateRankByJobId.get(String(left._id)) ?? Number.MAX_SAFE_INTEGER) -
          (candidateRankByJobId.get(String(right._id)) ?? Number.MAX_SAFE_INTEGER)
        )
      })
    const total = await this.countPublicJobs(normalized)
    const start = (normalized.page - 1) * normalized.limit
    const jobs = orderedJobs.slice(start, start + normalized.limit).map((job) => {
      if (!job.promotion) return job
      return {
        ...job,
        promotion: {
          is_sponsored:
            job.promotion.source === JobPromotionSource.EMPLOYER_PURCHASE && job.promotion.amount_paid > 0,
          priority: job.promotion.priority
        }
      }
    })
    const hydrateElapsedMs = performance.now() - hydrateStartedAt
    const totalElapsedMs = performance.now() - startedAt

    logger.debug(
      {
        mode: 'lexical',
        query_length: (normalized.q ?? '').length,
        page: normalized.page,
        limit: normalized.limit,
        lexical_ms: Number(lexicalElapsedMs.toFixed(2)),
        hydrate_ms: Number(hydrateElapsedMs.toFixed(2)),
        total_hits: total,
        total_ms: Number(totalElapsedMs.toFixed(2))
      },
      'Public jobs search completed'
    )

    return {
      items: jobs,
      pagination: {
        page: normalized.page,
        limit: normalized.limit,
        total,
        total_pages: Math.ceil(total / normalized.limit)
      }
    }
  }

  private async searchByMongoFilters(params: SearchPublicJobsParams & { search_in: 'title' | 'company' | 'both'; sort_by: NonNullable<SearchPublicJobsParams['sort_by']> }) {
    const now = new Date()
    const activePromotions = await databaseService.jobPromotions
      .find({
        type: JobPromotionType.HOMEPAGE_FEATURED,
        status: JobPromotionStatus.ACTIVE,
        starts_at: { $lte: now },
        ends_at: { $gt: now }
      })
      .sort({ priority: -1, starts_at: -1 })
      .toArray()
    const promotedIds = activePromotions.map((promotion) => promotion.job_id)
    const promotionPriorities = activePromotions.map((promotion) => promotion.priority)
    const pipeline: Document[] = [
      {
        $match: this.buildPublicMongoMatch({ ...params, q: undefined })
      },
      {
        $lookup: {
          from: databaseService.companies.collectionName,
          localField: 'company_id',
          foreignField: '_id',
          as: 'company'
        }
      },
      { $unwind: '$company' }
    ]

    const queryTokens = params.q?.trim().split(/\s+/).filter(Boolean) || []
    if (queryTokens.length) {
      const fields =
        params.search_in === 'company'
          ? ['company.company_name']
          : params.search_in === 'both'
            ? ['title', 'company.company_name']
            : ['title']
      const tokenConditions = queryTokens.map((token) => {
        const pattern = buildVietnameseInsensitivePattern(token)
        const fieldConditions = fields.map((field) => ({
          [field]: { $regex: pattern, $options: 'i' }
        }))
        return fieldConditions.length === 1 ? fieldConditions[0] : { $or: fieldConditions }
      })
      pipeline.push({
        $match: tokenConditions.length === 1 ? tokenConditions[0] : { $and: tokenConditions }
      })

      if (params.sort_by === 'relevance' && params.search_in !== 'company') {
        const titleConditions = queryTokens.map((token) => ({
          $regexMatch: {
            input: { $ifNull: ['$title', ''] },
            regex: buildVietnameseInsensitivePattern(token),
            options: 'i'
          }
        }))
        pipeline.push({
          $addFields: {
            _search_rank: {
              $cond: [{ $and: titleConditions }, 0, 1]
            }
          }
        })
      }
    }

    pipeline.push(
      {
        $addFields: {
          _promotion_index: { $indexOfArray: [promotedIds, '$_id'] }
        }
      },
      {
        $addFields: {
          _promotion_priority: {
            $let: {
              vars: {
                promotionIndex: { $indexOfArray: [promotedIds, '$_id'] }
              },
              in: {
                $cond: [
                  { $gte: ['$$promotionIndex', 0] },
                  { $arrayElemAt: [promotionPriorities, '$$promotionIndex'] },
                  -1
                ]
              }
            }
          }
        }
      },
      {
        $addFields: {
          _promotion_rank: { $cond: [{ $gte: ['$_promotion_index', 0] }, 0, 1] }
        }
      }
    )

    const sort: Record<string, 1 | -1> = {
      _promotion_rank: 1,
      _promotion_priority: -1
    }
    switch (params.sort_by) {
      case 'published_at':
        Object.assign(sort, { published_at: -1, _id: -1 })
        break
      case 'updated_at':
        pipeline.push({
          $addFields: {
            _sort_updated_at: { $ifNull: ['$updated_at', '$published_at'] }
          }
        })
        Object.assign(sort, { _sort_updated_at: -1, published_at: -1, _id: -1 })
        break
      case 'salary_desc':
        pipeline.push({
          $addFields: {
            _salary_is_negotiable_rank: {
              $cond: [{ $eq: [{ $ifNull: ['$salary.is_negotiable', false] }, true] }, 1, 0]
            }
          }
        })
        Object.assign(sort, {
          _salary_is_negotiable_rank: 1,
          'salary.max': -1,
          'salary.min': -1,
          published_at: -1,
          _id: -1
        })
        break
      case 'urgent':
        Object.assign(sort, { expired_at: 1, published_at: -1, _id: -1 })
        break
      default:
        if (params.q) Object.assign(sort, { _search_rank: 1 })
        Object.assign(sort, { published_at: -1, _id: -1 })
    }

    pipeline.push({
      $facet: {
        items: [
          { $sort: sort },
          { $skip: (params.page - 1) * params.limit },
          { $limit: params.limit },
          {
            $project: {
              _id: 1,
              title: 1,
              location: 1,
              job_type: 1,
              level: 1,
              salary: 1,
              skills: 1,
              published_at: 1,
              expired_at: 1,
              company: {
                _id: '$company._id',
                company_name: '$company.company_name',
                logo: '$company.logo'
              }
            }
          }
        ],
        total: [{ $count: 'count' }]
      }
    })

    const [result] = await databaseService.jobs
      .aggregate<{
        items: PublicJobListItem[]
        total: { count: number }[]
      }>(pipeline)
      .toArray()
    const promotionByJobId = new Map(activePromotions.map((promotion) => [String(promotion.job_id), promotion]))
    const items = (result?.items || []).map((job) => {
      const promotion = promotionByJobId.get(String(job._id))
      if (!promotion) return job
      return {
        ...job,
        promotion: {
          is_sponsored:
            promotion.source === JobPromotionSource.EMPLOYER_PURCHASE && promotion.amount_paid > 0,
          priority: promotion.priority
        }
      }
    })
    const total = result?.total[0]?.count || 0

    return {
      items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        total_pages: Math.ceil(total / params.limit)
      }
    }
  }

  async searchForChat(params: SearchPublicJobsParams) {
    const normalized = this.normalizeSearchParams(params)
    const startedAt = performance.now()

    const lexicalStartedAt = performance.now()
    const lexicalPromise = lexicalJobSearchService
      .search(normalized)
      .then((hits) => ({
        hits,
        elapsedMs: performance.now() - lexicalStartedAt
      }))
      .catch((error) => {
        logger.warn(
          { err: error, query_length: (normalized.q ?? '').length },
          'Public jobs lexical search failed; using fallback'
        )

        return {
          hits: [],
          elapsedMs: performance.now() - lexicalStartedAt
        }
      })

    const requiresLexicalMatch = this.isShortRoleKeywordQuery(normalized.q)
    const semanticStartedAt = performance.now()
    const semanticPromise = requiresLexicalMatch
      ? Promise.resolve({
          hits: [],
          embeddingElapsedMs: 0,
          semanticSearchElapsedMs: 0,
          totalElapsedMs: 0,
          fallback: false
        })
      : semanticJobSearchService
          .search(normalized)
          .then((result) => ({
            ...result,
            totalElapsedMs: performance.now() - semanticStartedAt,
            fallback: false
          }))
          .catch((error) => {
            logger.warn(
              { err: error, query_length: (normalized.q ?? '').length },
              'Public jobs semantic search failed; using fallback'
            )

            return {
              hits: [],
              embeddingElapsedMs: 0,
              semanticSearchElapsedMs: 0,
              totalElapsedMs: performance.now() - semanticStartedAt,
              fallback: true
            }
          })

    const [{ hits: lexicalHits, elapsedMs: lexicalElapsedMs }, semanticResult] = await Promise.all([
      lexicalPromise,
      semanticPromise
    ])

    const mergeStartedAt = performance.now()
    const candidates = requiresLexicalMatch
      ? lexicalHits
          .map((hit) => ({
            job_id: hit.job_id,
            lexical_score: hit.score,
            semantic_score: 0,
            final_score: hit.score
          }))
          .sort((left, right) => right.lexical_score - left.lexical_score)
      : hybridJobSearchService.mergeSearchCandidates(lexicalHits, semanticResult.hits)
    const rankingResult = requiresLexicalMatch
      ? {
          items: candidates,
          semanticRescueCount: 0
        }
      : normalized.q
      ? hybridJobSearchService.applySearchThresholdAndSort(candidates)
      : {
          // A filter-only search has no relevance score; keep all lexical matches.
          items: candidates,
          semanticRescueCount: 0
        }
    const ranked = rankingResult.items
    const mergeElapsedMs = performance.now() - mergeStartedAt

    const hydrateStartedAt = performance.now()
    const candidateJobs = await this.hydratePublicJobsFromMongo(
      ranked.map((item) => item.job_id),
      normalized
    )
    const validJobIds = new Set(candidateJobs.map((job) => String(job._id)))
    const validCandidates = ranked.filter((item) => validJobIds.has(item.job_id))
    const total = requiresLexicalMatch ? await this.countPublicJobs(normalized) : validCandidates.length
    const start = (normalized.page - 1) * normalized.limit
    const pagedCandidates = validCandidates.slice(start, start + normalized.limit)
    const jobs = this.attachAndPreserveOrder(pagedCandidates, candidateJobs)
    const hydrateElapsedMs = performance.now() - hydrateStartedAt
    const totalElapsedMs = performance.now() - startedAt
    const scorePreview = this.buildScorePreview(pagedCandidates, jobs)

    logger.debug(
      {
        mode: 'hybrid',
        query_length: (normalized.q ?? '').length,
        page: normalized.page,
        limit: normalized.limit,
        lexical_ms: Number(lexicalElapsedMs.toFixed(2)),
        embedding_ms: Number(semanticResult.embeddingElapsedMs.toFixed(2)),
        semantic_es_ms: Number(semanticResult.semanticSearchElapsedMs.toFixed(2)),
        semantic_total_ms: Number(semanticResult.totalElapsedMs.toFixed(2)),
        semantic_fallback: semanticResult.fallback,
        merge_rank_ms: Number(mergeElapsedMs.toFixed(2)),
        hydrate_ms: Number(hydrateElapsedMs.toFixed(2)),
        total_candidates: candidates.length,
        total_ranked: total,
        semantic_rescue_count: rankingResult.semanticRescueCount,
        top_scores: scorePreview,
        total_ms: Number(totalElapsedMs.toFixed(2))
      },
      'Public jobs hybrid search completed'
    )

    return {
      items: jobs,
      pagination: {
        page: normalized.page,
        limit: normalized.limit,
        total,
        total_pages: Math.ceil(total / normalized.limit)
      }
    }
  }

  normalizeSearchParams(params: SearchPublicJobsParams): SearchPublicJobsParams {
    return {
      ...params,
      q: params.q?.trim() || '',
      location: this.normalizeLocation(params.location),
      page: Math.max(1, params.page),
      limit: Math.max(1, params.limit)
    }
  }

  private normalizeLocation(location?: string) {
    if (!location) {
      return undefined
    }

    return location
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\u0111/g, 'd')
      .replace(/\u0110/g, 'D')
      .replace(/\s+/g, ' ')
  }

  private isShortRoleKeywordQuery(query?: string) {
    if (!query) {
      return false
    }

    return query.trim().split(/\s+/).filter(Boolean).length <= 2
  }

  async countPublicJobs(params: SearchPublicJobsParams): Promise<number> {
    const normalized = this.normalizeSearchParams(params)
    return databaseService.jobs.countDocuments(this.buildPublicMongoMatch(normalized))
  }

  async getPublicJobDetail(jobId: string): Promise<PublicJobDetail | null> {
    if (!ObjectId.isValid(jobId)) {
      return null
    }

    const [job] = await databaseService.jobs
      .aggregate<PublicJobDetail>([
        {
          $match: {
            _id: new ObjectId(jobId),
            ...this.buildPublicMongoMatch({ page: 1, limit: 1 })
          }
        },
        {
          $lookup: {
            from: databaseService.companies.collectionName,
            localField: 'company_id',
            foreignField: '_id',
            as: 'company'
          }
        },
        {
          $unwind: '$company'
        },
        {
          $project: {
            job: {
              _id: '$_id',
              title: '$title',
              description: '$description',
              requirements: '$requirements',
              benefits: '$benefits',
              salary: '$salary',
              location: '$location',
              job_type: '$job_type',
              level: '$level',
              category_ids: '$category_ids',
              skills: '$skills',
              quantity: '$quantity',
              expired_at: '$expired_at',
              published_at: '$published_at'
            },
            company: {
              _id: '$company._id',
              company_name: '$company.company_name',
              logo: '$company.logo',
              website: '$company.website',
              address: '$company.address',
              description: '$company.description'
            }
          }
        }
      ])
      .toArray()

    return job || null
  }

  private buildPublicMongoMatch(params: SearchPublicJobsParams) {
    const match = {
      status: JobStatus.OPEN,
      moderation_status: JobModerationStatus.ACTIVE,
      published_at: { $ne: null },
      expired_at: { $gt: new Date() }
    } as unknown as Filter<Job>

    if (params.location) {
      match.location = { $regex: buildVietnameseInsensitivePattern(params.location), $options: 'i' }
    }
    if (params.job_type) match.job_type = params.job_type
    if (params.level) match.level = params.level
    if (params.category_id) match.category_ids = new ObjectId(params.category_id)
    if (params.posted_within_days) {
      match.published_at = {
        $gte: new Date(Date.now() - params.posted_within_days * 24 * 60 * 60 * 1000)
      }
    }
    if (params.salary_band === 'negotiable') {
      match['salary.is_negotiable'] = true
    } else if (params.salary_band === 'under-15') {
      match['salary.is_negotiable'] = { $ne: true }
      match['salary.currency'] = 'VND'
      match['salary.min'] = { $lte: 15000000 }
    } else if (params.salary_band === '15-to-25') {
      match['salary.is_negotiable'] = { $ne: true }
      match['salary.currency'] = 'VND'
      match['salary.min'] = { $lte: 25000000 }
      match['salary.max'] = { $gte: 15000000 }
    } else if (params.salary_band === '25-plus') {
      match['salary.is_negotiable'] = { $ne: true }
      match['salary.currency'] = 'VND'
      match['salary.max'] = { $gte: 25000000 }
    }
    if (params.salary) {
      const salary = params.salary
      if (salary.operator === 'contains_point') {
        match['salary.min'] = { $lte: salary.value }
        match['salary.max'] = { $gte: salary.value }
      } else if (salary.operator === 'min_gte') {
        match['salary.min'] = { $gte: salary.value }
      } else {
        match['salary.max'] = { $lte: salary.value }
      }
    }

    if (params.q) {
      const escapedQuery = _.escapeRegExp(params.q)
      const fields = params.search_in === 'title' ? ['title'] : ['title', 'skills', 'description', 'requirements', 'benefits']
      match.$or = fields.map((field) => ({
        [field]: { $regex: escapedQuery, $options: 'i' }
      }))
    }

    return match
  }

  private async hydratePublicJobsFromMongo(jobIds: string[], params?: SearchPublicJobsParams) {
    if (jobIds.length === 0) {
      return []
    }

    const objectIds = jobIds.map((id) => new ObjectId(id))

    return databaseService.jobs
      .aggregate<PublicJobListItem>([
        {
          $match: {
            _id: { $in: objectIds },
            ...this.buildPublicMongoMatch(params || { page: 1, limit: 1 })
          }
        },
        {
          $lookup: {
            from: databaseService.companies.collectionName,
            localField: 'company_id',
            foreignField: '_id',
            as: 'company'
          }
        },
        {
          $unwind: '$company'
        },
        {
          $project: {
            _id: 1,
            title: 1,
            location: 1,
            job_type: 1,
            level: 1,
            salary: 1,
            skills: 1,
            published_at: 1,
            expired_at: 1,
            company: {
              _id: '$company._id',
              company_name: '$company.company_name',
              logo: '$company.logo'
            }
          }
        }
      ])
      .toArray()
  }

  private attachAndPreserveOrder(candidates: SearchCandidate[], jobs: PublicJobListItem[]) {
    const jobsMap = new Map(jobs.map((job) => [String(job._id), job]))

    return candidates
      .map((candidate) => jobsMap.get(candidate.job_id) || null)
      .filter((job): job is PublicJobListItem => job !== null)
  }

  private buildScorePreview(candidates: SearchCandidate[], jobs: PublicJobListItem[]): SearchScorePreview[] {
    const jobsMap = new Map(jobs.map((job) => [String(job._id), job]))

    return candidates.slice(0, 5).map((candidate) => ({
      job_id: candidate.job_id,
      title: jobsMap.get(candidate.job_id)?.title,
      lexical_score: Number(candidate.lexical_score.toFixed(4)),
      semantic_score: Number(candidate.semantic_score.toFixed(4)),
      final_score: Number(candidate.final_score.toFixed(4))
    }))
  }
}

const publicJobSearchService = new PublicJobSearchService()
export default publicJobSearchService
