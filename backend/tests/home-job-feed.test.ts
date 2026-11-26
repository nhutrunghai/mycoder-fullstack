const mockAggregate = jest.fn()
const mockPromotionAggregate = jest.fn()
const mockUpdateMany = jest.fn()

jest.mock('../src/configs/database.config', () => ({
  __esModule: true,
  default: {
    jobs: { aggregate: mockAggregate, collectionName: 'jobs' },
    companies: { collectionName: 'companies' },
    jobPromotions: { aggregate: mockPromotionAggregate, updateMany: mockUpdateMany }
  }
}))
jest.mock('../src/services/chat/indexing/job-index.service', () => ({ __esModule: true, default: {} }))
jest.mock('../src/services/chat/search/public-job-search.service', () => ({ __esModule: true, default: {} }))

import jobsService from '../src/services/client/job.service'
import { JobLevel } from '../src/constants/enums'

describe('homepage filtered aggregation pipelines', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    const cursor = { toArray: async () => [{ items: [], total: [{ count: 31 }] }] }
    mockAggregate.mockReturnValue(cursor)
    mockPromotionAggregate.mockReturnValue(cursor)
    mockUpdateMany.mockResolvedValue({})
  })

  it('uses the filtered total and applies filters before paging latest jobs', async () => {
    const result = await jobsService.getLatestPublicJobs({ page: 2, limit: 9, level: JobLevel.SENIOR })
    const pipeline = mockAggregate.mock.calls[0][0]
    expect(pipeline[0].$match).toMatchObject({
      status: 'open', moderation_status: 'active', level: 'senior', published_at: { $ne: null }
    })
    expect(pipeline.find((stage: { $facet?: unknown }) => stage.$facet).$facet.items[0]).toEqual({ $skip: 9 })
    expect(result.pagination).toMatchObject({ total: 31, total_pages: 4, page: 2 })
  })

  it('selects paid, active homepage promotions before deduplication and pagination', async () => {
    await jobsService.getFeaturedPublicJobs({ page: 1, limit: 3, paid_only: true, location: 'Ha Noi' })
    const pipeline = mockPromotionAggregate.mock.calls[0][0]
    expect(pipeline[0].$match).toMatchObject({
      type: 'homepage_featured', status: 'active', source: 'employer_purchase', amount_paid: { $gt: 0 }
    })
    expect(pipeline[0].$match.starts_at.$lte).toBeInstanceOf(Date)
    expect(pipeline[0].$match.ends_at.$gt).toBeInstanceOf(Date)
    expect(pipeline.some((stage: { $match?: Record<string, unknown> }) =>
      stage.$match?.['job.location'] === 'Ha Noi' && stage.$match?.['job.status'] === 'open'
    )).toBe(true)
    const projection = pipeline.find((stage: { $facet?: unknown }) => stage.$facet).$facet.items.at(-1).$project
    expect(projection.promotion.is_sponsored).toEqual({
      $and: [{ $eq: ['$source', 'employer_purchase'] }, { $gt: ['$amount_paid', 0] }]
    })
  })

  it('keeps admin grants eligible in the existing non-paid-only featured feed', async () => {
    await jobsService.getFeaturedPublicJobs({ page: 1, limit: 9 })
    const match = mockPromotionAggregate.mock.calls[0][0][0].$match
    expect(match.source).toBeUndefined()
    expect(match.amount_paid).toBeUndefined()
  })
})
