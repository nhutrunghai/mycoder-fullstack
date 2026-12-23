import ElasticsearchConfig from '~/configs/elasticsearch.config'
import env from '~/configs/env.config'
import { JobModerationStatus, JobStatus } from '~/constants/enums'
import { SEARCH_CANDIDATE_LIMIT, SearchHit, SearchPublicJobsParams } from './job-search.type'
import { buildVietnameseInsensitivePattern } from './location-pattern.util'

class LexicalJobSearchService {
  async search(params: SearchPublicJobsParams, candidateLimit = SEARCH_CANDIDATE_LIMIT): Promise<SearchHit[]> {
    const queryText = params.q?.trim() || ''
    const boolQuery: {
      must?: object[]
      filter: object[]
    } = {
      filter: this.buildPublicSearchFilters(params)
    }

    if (queryText) {
      boolQuery.must = [
        {
          multi_match: {
            query: queryText,
            fields:
              params.search_in === 'title'
                ? ['title']
                : ['title^4', 'skills^3', 'category_names^2', 'description', 'requirements', 'benefits']
          }
        }
      ]
    }

    const response = await ElasticsearchConfig.getInstance().search({
      index: env.PUBLIC_JOBS_SEARCH_INDEX,
      size: candidateLimit,
      query: {
        bool: boolQuery
      },
      ...(queryText ? {} : { sort: [{ published_at: { order: 'desc' } }] })
    })

    return response.hits.hits.map((hit) => ({
      job_id: String(hit._id),
      score: hit._score || 0
    }))
  }

  buildPublicSearchFilters(params: SearchPublicJobsParams) {
    const filters: object[] = [
      { term: { status: JobStatus.OPEN } },
      { term: { moderation_status: JobModerationStatus.ACTIVE } },
      { exists: { field: 'published_at' } },
      { range: { expired_at: { gt: new Date().toISOString() } } }
    ]

    if (params.location) {
      const locationPattern = buildVietnameseInsensitivePattern(params.location)
      filters.push({
        regexp: {
          location: {
            value: `.*${locationPattern}.*`,
            case_insensitive: true
          }
        }
      })
    }

    if (params.job_type) {
      filters.push({ term: { job_type: params.job_type } })
    }

    if (params.level) {
      filters.push({ term: { level: params.level } })
    }
    if (params.exclude_level) {
      filters.push({ bool: { must_not: [{ term: { level: params.exclude_level } }] } })
    }

    if (params.category_id) {
      filters.push({ term: { category_ids: params.category_id } })
    }

    if (params.posted_within_days) {
      filters.push({
        range: {
          published_at: {
            gte: new Date(Date.now() - params.posted_within_days * 24 * 60 * 60 * 1000).toISOString()
          }
        }
      })
    }

    if (params.salary_band === 'under-15') {
      filters.push({ range: { 'salary.max': { lte: 15000000 } } })
    } else if (params.salary_band === '15-to-25') {
      filters.push({ range: { 'salary.max': { gte: 15000000 } } })
      filters.push({ range: { 'salary.min': { lte: 25000000 } } })
    } else if (params.salary_band === '25-plus') {
      filters.push({ range: { 'salary.max': { gte: 25000000 } } })
    }

    if (params.salary) {
      if (params.salary.operator === 'contains_point') {
        filters.push({ range: { 'salary.min': { lte: params.salary.value } } })
        filters.push({ range: { 'salary.max': { gte: params.salary.value } } })
      } else if (params.salary.operator === 'min_gte') {
        filters.push({ range: { 'salary.min': { gte: params.salary.value } } })
      } else {
        filters.push({ range: { 'salary.max': { lte: params.salary.value } } })
      }
    }

    return filters
  }
}

const lexicalJobSearchService = new LexicalJobSearchService()
export default lexicalJobSearchService
