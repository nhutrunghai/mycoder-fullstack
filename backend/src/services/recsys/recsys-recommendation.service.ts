import { ObjectId } from 'mongodb'
import databaseService from '~/configs/database.config.js'
import { JobModerationStatus, JobStatus } from '~/constants/enums.js'
import jobsService from '~/services/client/job.service.js'
import { buildHomeJobFilter, HomeJobFilters } from '~/services/client/home-job-filter.js'
import gorseClient from './gorse.client.js'

type RecommendationParams = HomeJobFilters & {
  page: number
  limit: number
}

type RecommendationJobRow = {
  _id: ObjectId
  title?: string
  skills?: string[]
  category_ids?: ObjectId[]
  job_type?: string
  level?: string
  [key: string]: unknown
}

const RECOMMENDATION_POOL_SIZE = 1000

class RecsysRecommendationService {
  async getHome(userId: string | undefined, params: RecommendationParams) {
    const [personalizedIds, popularIds, latestIds] = await Promise.all([
      userId ? this.safeIds(() => gorseClient.recommend(userId, RECOMMENDATION_POOL_SIZE)) : Promise.resolve([]),
      this.safeIds(() => gorseClient.popular(RECOMMENDATION_POOL_SIZE)),
      this.safeIds(() => gorseClient.latest(RECOMMENDATION_POOL_SIZE))
    ])

    const [personalized, popular, latest] = await Promise.all([
      this.resolveIds(personalizedIds, params, userId),
      this.resolveIds(popularIds, params),
      this.resolveIds(latestIds, params)
    ])

    const fallback = await jobsService.getLatestPublicJobs({
      ...params,
      page: params.page,
      limit: params.limit
    })

    return {
      personalized: personalized.items.length
        ? personalized
        : userId && fallback.items.length
          ? fallback
          : popular.items.length
            ? popular
            : fallback,
      popular: popular.items.length ? popular : fallback,
      latest: latest.items.length ? latest : fallback
    }
  }

  async getSimilar(jobId: string, params: RecommendationParams) {
    const ids = await this.safeIds(() => gorseClient.similar(jobId, params.limit * 3))
    const result = await this.resolveIds(
      ids.filter((id) => id !== jobId),
      params
    )
    if (result.items.length) return result

    const fallback = await jobsService.getLatestPublicJobs({
      ...params,
      page: 1,
      limit: params.limit + 1
    })
    return {
      ...fallback,
      items: fallback.items.filter((item) => String(item._id) !== jobId).slice(0, params.limit)
    }
  }

  private async safeIds(callback: () => Promise<string[]>) {
    try {
      return await callback()
    } catch {
      return []
    }
  }

  private async resolveIds(ids: string[], params: RecommendationParams, userId?: string) {
    const uniqueIds = [...new Set(ids)].filter((id) => ObjectId.isValid(id))
    if (!uniqueIds.length) {
      return {
        items: [],
        pagination: { page: params.page, limit: params.limit, total: 0, total_pages: 0, has_next: false }
      }
    }
    const candidateIds = userId ? await this.expandPersonalizedIds(uniqueIds, userId, params) : uniqueIds

    const match = {
      status: JobStatus.OPEN,
      moderation_status: JobModerationStatus.ACTIVE,
      published_at: { $ne: null },
      expired_at: { $gt: new Date() },
      _id: { $in: candidateIds.map((id) => new ObjectId(id)) },
      ...buildHomeJobFilter(params)
    }
    const rows = await databaseService.jobs
      .aggregate<any>([
        { $match: match },
        {
          $lookup: {
            from: databaseService.companies.collectionName,
            localField: 'company_id',
            foreignField: '_id',
            as: 'company'
          }
        },
        { $unwind: '$company' },
        {
          $project: {
            _id: 1,
            title: 1,
            location: 1,
            job_type: 1,
            level: 1,
            category_ids: 1,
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
    const orderedRows = userId
      ? await this.rerankPersonalizedRows(rows as RecommendationJobRow[], candidateIds, userId)
      : this.orderRows(rows as RecommendationJobRow[], candidateIds)
    const items = orderedRows
      .map(({ category_ids: _categoryIds, ...item }) => item)
      .slice((params.page - 1) * params.limit, params.page * params.limit)
    const total = rows.length
    const totalPages = Math.ceil(total / params.limit)

    return {
      items,
      pagination: {
        page: params.page,
        limit: params.limit,
        total,
        total_pages: totalPages,
        has_next: params.page < totalPages
      }
    }
  }

  private orderRows(rows: RecommendationJobRow[], ids: string[]) {
    const order = new Map(ids.map((id, index) => [id, index]))
    return rows.sort((left, right) => (order.get(String(left._id)) ?? 0) - (order.get(String(right._id)) ?? 0))
  }

  private async expandPersonalizedIds(ids: string[], userId: string, params: RecommendationParams) {
    const positiveIds = await this.getPositiveJobIds(userId)
    if (!positiveIds.length || params.category_id) return ids

    const positiveJobs = await databaseService.jobs
      .find({ _id: { $in: positiveIds } }, { projection: { category_ids: 1 } })
      .toArray()
    const categoryIds = [
      ...new Set(positiveJobs.flatMap((job) => (job.category_ids || []).map((categoryId) => String(categoryId))))
    ].filter(ObjectId.isValid)
    if (!categoryIds.length) return ids

    const match = {
      status: JobStatus.OPEN,
      moderation_status: JobModerationStatus.ACTIVE,
      published_at: { $ne: null },
      expired_at: { $gt: new Date() },
      category_ids: { $in: categoryIds.map((categoryId) => new ObjectId(categoryId)) },
      ...buildHomeJobFilter(params)
    }
    const relatedJobs = await databaseService.jobs
      .find(match as any, { projection: { _id: 1 } })
      .limit(RECOMMENDATION_POOL_SIZE)
      .toArray()
    const positiveIdSet = new Set(positiveIds.map((id) => String(id)))

    return [...new Set([...ids, ...relatedJobs.map((job) => String(job._id))])].filter((id) => !positiveIdSet.has(id))
  }

  private async getPositiveJobIds(userId: string) {
    if (!ObjectId.isValid(userId)) return []
    const [favorites, applications] = await Promise.all([
      databaseService.favoriteJobs.find({ user_id: new ObjectId(userId) }, { projection: { job_id: 1 } }).toArray(),
      databaseService.jobApplications
        .find({ candidate_id: new ObjectId(userId) }, { projection: { job_id: 1 } })
        .toArray()
    ])
    return [
      ...new Set([
        ...favorites.map((favorite) => String(favorite.job_id)),
        ...applications.map((application) => String(application.job_id))
      ])
    ]
      .filter(ObjectId.isValid)
      .map((id) => new ObjectId(id))
  }

  /**
   * Gorse supplies the candidate pool. This lightweight second pass keeps its
   * personalization while preventing the FM ranker from over-weighting a
   * neighbouring interest group in a small or synthetic dataset.
   */
  private async rerankPersonalizedRows(rows: RecommendationJobRow[], ids: string[], userId: string) {
    if (!ObjectId.isValid(userId) || !rows.length) return this.orderRows(rows, ids)

    const positiveIds = await this.getPositiveJobIds(userId)
    const positiveWeights = new Map<string, number>()
    const favoriteIds = await databaseService.favoriteJobs
      .find({ user_id: new ObjectId(userId) }, { projection: { job_id: 1 } })
      .toArray()
    const applicationIds = await databaseService.jobApplications
      .find({ candidate_id: new ObjectId(userId) }, { projection: { job_id: 1 } })
      .toArray()
    for (const favorite of favoriteIds) {
      const jobId = String(favorite.job_id)
      positiveWeights.set(jobId, (positiveWeights.get(jobId) || 0) + 3)
    }
    for (const application of applicationIds) {
      const jobId = String(application.job_id)
      positiveWeights.set(jobId, (positiveWeights.get(jobId) || 0) + 6)
    }

    if (!positiveWeights.size) return this.orderRows(rows, ids)

    const positiveJobs = await databaseService.jobs
      .find({ _id: { $in: positiveIds } }, { projection: { category_ids: 1, skills: 1, job_type: 1, level: 1 } })
      .toArray()

    if (!positiveJobs.length) return this.orderRows(rows, ids)

    const categoryAffinity = new Map<string, number>()
    const skillAffinity = new Map<string, number>()
    const typeAffinity = new Map<string, number>()
    const levelAffinity = new Map<string, number>()
    let totalWeight = 0

    for (const job of positiveJobs) {
      const weight = positiveWeights.get(String(job._id)) || 0
      totalWeight += weight
      for (const categoryId of job.category_ids || []) {
        const key = String(categoryId)
        categoryAffinity.set(key, (categoryAffinity.get(key) || 0) + weight)
      }
      for (const skill of job.skills || []) {
        const key = normalizeToken(skill)
        if (key) skillAffinity.set(key, (skillAffinity.get(key) || 0) + weight)
      }
      if (job.job_type) typeAffinity.set(job.job_type, (typeAffinity.get(job.job_type) || 0) + weight)
      if (job.level) levelAffinity.set(job.level, (levelAffinity.get(job.level) || 0) + weight)
    }

    if (!totalWeight) return this.orderRows(rows, ids)

    const originalOrder = new Map(ids.map((id, index) => [id, index]))
    const poolSize = Math.max(ids.length, 1)
    return rows.sort((left, right) => {
      const leftScore =
        this.personalizedScore(left, totalWeight, categoryAffinity, skillAffinity, typeAffinity, levelAffinity) +
        this.gorseOrderScore(String(left._id), originalOrder, poolSize)
      const rightScore =
        this.personalizedScore(right, totalWeight, categoryAffinity, skillAffinity, typeAffinity, levelAffinity) +
        this.gorseOrderScore(String(right._id), originalOrder, poolSize)
      return rightScore - leftScore
    })
  }

  private personalizedScore(
    job: RecommendationJobRow,
    totalWeight: number,
    categoryAffinity: Map<string, number>,
    skillAffinity: Map<string, number>,
    typeAffinity: Map<string, number>,
    levelAffinity: Map<string, number>
  ) {
    const categoryScore = (job.category_ids || []).reduce(
      (score, categoryId) => score + (categoryAffinity.get(String(categoryId)) || 0),
      0
    )
    const skillScore = (job.skills || []).reduce(
      (score, skill) => score + (skillAffinity.get(normalizeToken(skill)) || 0),
      0
    )
    const typeScore = job.job_type ? typeAffinity.get(job.job_type) || 0 : 0
    const levelScore = job.level ? levelAffinity.get(job.level) || 0 : 0

    return (
      (categoryScore / totalWeight) * 60 +
      (skillScore / totalWeight) * 25 +
      (typeScore / totalWeight) * 10 +
      (levelScore / totalWeight) * 5
    )
  }

  private gorseOrderScore(jobId: string, order: Map<string, number>, poolSize: number) {
    const index = order.get(jobId) ?? poolSize
    return Math.max(0, 2 * (1 - index / poolSize))
  }
}

function normalizeToken(value: string) {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

const recsysRecommendationService = new RecsysRecommendationService()
export default recsysRecommendationService
