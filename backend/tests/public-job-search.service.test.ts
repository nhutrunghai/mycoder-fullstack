const mockCountDocuments = jest.fn()
const mockAggregate = jest.fn()
const mockPromotionFind = jest.fn()

jest.mock('../src/configs/database.config.js', () => ({
  __esModule: true,
  default: {
    jobs: {
      countDocuments: mockCountDocuments,
      aggregate: mockAggregate
    },
    jobPromotions: {
      find: mockPromotionFind
    },
    companies: {
      collectionName: 'companies'
    }
  }
}))

jest.mock('../src/services/chat/search/lexical-job-search.service.js', () => ({
  __esModule: true,
  default: {
    search: jest.fn(),
    buildPublicSearchFilters: jest.fn()
  }
}))

jest.mock('../src/services/chat/search/semantic-job-search.service.js', () => ({
  __esModule: true,
  default: {
    search: jest.fn()
  }
}))

import publicJobSearchService from '../src/services/chat/search/public-job-search.service.js'
import lexicalJobSearchService from '../src/services/chat/search/lexical-job-search.service.js'
import semanticJobSearchService from '../src/services/chat/search/semantic-job-search.service.js'
import { buildVietnameseInsensitivePattern } from '../src/services/chat/search/location-pattern.util.js'

describe('public job search database-wide count', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockCountDocuments.mockResolvedValue(37)
    mockPromotionFind.mockReturnValue({
      sort: () => ({
        toArray: jest.fn().mockResolvedValue([])
      })
    })
  })

  it('requires a non-null published_at value', async () => {
    await expect(
      publicJobSearchService.countPublicJobs({
        q: 'DevOps',
        page: 1,
        limit: 10
      })
    ).resolves.toBe(37)

    expect(mockCountDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'open',
        moderation_status: 'active',
        published_at: { $ne: null },
        $or: expect.any(Array)
      })
    )
  })

  it('translates a point salary filter into a database-wide salary overlap predicate', async () => {
    await publicJobSearchService.countPublicJobs({
      salary: { operator: 'contains_point', value: 30000000, currency: 'VND' },
      page: 1,
      limit: 10
    })

    expect(mockCountDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        'salary.min': { $lte: 30000000 },
        'salary.max': { $gte: 30000000 }
      })
    )
  })

  it('applies the public search filters to MongoDB verification and counts', async () => {
    await publicJobSearchService.countPublicJobs({
      location: 'Ha Noi',
      job_type: 'full-time',
      level: 'senior',
      category_id: '507f1f77bcf86cd799439011',
      salary_band: '15-to-25',
      posted_within_days: 7,
      page: 1,
      limit: 10
    })

    expect(mockCountDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        location: { $regex: expect.stringContaining('[aàáảãạâầấẩẫậăằắẳẵặ]'), $options: 'i' },
        job_type: 'full-time',
        level: 'senior',
        category_ids: expect.anything(),
        'salary.min': { $lte: 25000000 },
        'salary.max': { $gte: 15000000 },
        published_at: { $gte: expect.any(Date) }
      })
    )
  })

  it('matches salary ranges that overlap the under-15 million band', async () => {
    await publicJobSearchService.countPublicJobs({
      salary_band: 'under-15',
      page: 1,
      limit: 10
    })

    expect(mockCountDocuments).toHaveBeenCalledWith(
      expect.objectContaining({
        'salary.is_negotiable': { $ne: true },
        'salary.currency': 'VND',
        'salary.min': { $lte: 15000000 }
      })
    )
  })

  it('places active promoted jobs before regular public search results', async () => {
    const regularId = '507f1f77bcf86cd799439011'
    const promotedId = '507f1f77bcf86cd799439012'
    const promotedObjectId = { toString: () => promotedId }
    const regularObjectId = { toString: () => regularId }
    const promotion = {
      job_id: promotedObjectId,
      source: 'employer_purchase',
      amount_paid: 1000,
      priority: 5
    }
    mockPromotionFind.mockReturnValue({
      sort: () => ({
        toArray: jest.fn().mockResolvedValue([promotion])
      })
    })
    jest.mocked(lexicalJobSearchService.search).mockResolvedValue([
      { job_id: regularId, score: 20 },
      { job_id: promotedId, score: 2 }
    ])
    mockAggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([
        { _id: regularObjectId, title: 'Regular role', company: { company_name: 'A' } },
        { _id: promotedObjectId, title: 'Promoted role', company: { company_name: 'B' } }
      ])
    })
    mockCountDocuments.mockResolvedValue(2)

    const result = await publicJobSearchService.searchForPublicPage({ page: 1, limit: 10 })

    expect(result.items.map((item) => item.title)).toEqual(['Promoted role', 'Regular role'])
    expect(result.items[0].promotion).toEqual({ is_sponsored: true, priority: 5 })
  })

  it('searches company names by every query token and uses the same aggregation count for pagination', async () => {
    mockAggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([
        {
          items: [{ _id: { toString: () => '507f1f77bcf86cd799439011' }, title: 'Developer' }],
          total: [{ count: 14 }]
        }
      ])
    })

    const result = await publicJobSearchService.searchForPublicPage({
      q: 'North Star',
      search_in: 'company',
      sort_by: 'published_at',
      page: 2,
      limit: 5
    })

    expect(result.pagination).toEqual({ page: 2, limit: 5, total: 14, total_pages: 3 })
    expect(mockCountDocuments).not.toHaveBeenCalled()

    const pipeline = mockAggregate.mock.calls[0][0]
    const tokenMatch = pipeline.find((stage: { $match?: { $and?: unknown[] } }) => stage.$match?.$and)
    expect(tokenMatch.$match.$and).toEqual([
      { 'company.company_name': { $regex: buildVietnameseInsensitivePattern('North'), $options: 'i' } },
      { 'company.company_name': { $regex: buildVietnameseInsensitivePattern('Star'), $options: 'i' } }
    ])
    const itemsPipeline = pipeline.find((stage: { $facet?: { items?: unknown[] } }) => stage.$facet?.items)?.$facet.items
    expect(itemsPipeline.find((stage: { $sort?: object }) => stage.$sort)?.$sort).toMatchObject({
      _promotion_rank: 1,
      _promotion_priority: -1,
      published_at: -1
    })
  })

  it('sorts urgent results by the nearest job deadline and applies negotiable salary filtering in MongoDB', async () => {
    mockAggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([{ items: [], total: [] }])
    })

    await publicJobSearchService.searchForPublicPage({
      salary_band: 'negotiable',
      sort_by: 'urgent',
      page: 1,
      limit: 10
    })

    const pipeline = mockAggregate.mock.calls[0][0]
    expect(pipeline[0].$match).toEqual(
      expect.objectContaining({
        'salary.is_negotiable': true
      })
    )
    const itemsPipeline = pipeline.find((stage: { $facet?: { items?: unknown[] } }) => stage.$facet?.items)?.$facet.items
    expect(itemsPipeline.find((stage: { $sort?: object }) => stage.$sort)?.$sort).toMatchObject({
      _promotion_rank: 1,
      expired_at: 1
    })
    expect(lexicalJobSearchService.search).not.toHaveBeenCalled()
  })

  it.each(['Backend', 'Web Designer', 'lập trình phía máy chủ'])('uses both branches and verifies without keyword for %s', async (q) => {
    jest.mocked(lexicalJobSearchService.search).mockResolvedValue([
      { job_id: '507f1f77bcf86cd799439011', score: 12 },
      { job_id: '507f1f77bcf86cd799439013', score: 4 }
    ])
    jest.mocked(semanticJobSearchService.search).mockResolvedValue({
      hits: [
        { job_id: '507f1f77bcf86cd799439011', score: 1.9 },
        { job_id: '507f1f77bcf86cd799439012', score: 2 }
      ],
      embeddingElapsedMs: 1,
      semanticSearchElapsedMs: 1
    })
    mockAggregate.mockReturnValue({
      toArray: jest.fn().mockResolvedValue([
        {
          _id: { toString: () => '507f1f77bcf86cd799439011' },
          title: 'Backend Developer',
          location: 'Ha Noi',
          job_type: 'full-time',
          level: 'junior',
          salary: {},
          skills: [],
          company: { _id: {}, company_name: 'JobGo' }
        },
        {
          _id: { toString: () => '507f1f77bcf86cd799439012' },
          title: 'Backend Engineer',
          location: 'Ha Noi',
          job_type: 'full-time',
          level: 'middle',
          salary: {},
          skills: [],
          company: { _id: {}, company_name: 'JobGo' }
        }
      ])
    })

    const result = await publicJobSearchService.searchForChat({
      q,
      location: 'Hà Nội',
      page: 1,
      limit: 10
    })

    expect(result.pagination.total).toBe(2)
    expect(result.items).toHaveLength(2)
    expect(semanticJobSearchService.search).toHaveBeenCalled()
    expect(lexicalJobSearchService.search).toHaveBeenCalled()
    const match = mockAggregate.mock.calls[0][0][0].$match
    expect(match.$or).toBeUndefined()
    expect(match.location).toBeDefined()
    expect(match.expired_at).toBeDefined()
    expect(match._id.$in).toHaveLength(2)
    expect(mockCountDocuments).not.toHaveBeenCalled()
  })

  it('applies filters without embedding and without a 100 job ceiling', async () => {
    mockAggregate.mockReturnValueOnce({ toArray: async () => [{ items: [], total: [{ count: 113 }] }] })
    const result = await publicJobSearchService.searchForChat({ q: ' ', location: 'Hà Nội', page: 1, limit: 5 })
    expect(result.pagination.total_pages).toBe(23)
    expect(semanticJobSearchService.search).not.toHaveBeenCalled()
    expect(lexicalJobSearchService.search).not.toHaveBeenCalled()
  })

  it.each(['semantic', 'lexical'])('keeps the surviving branch when %s fails', async (failed) => {
    const job_id = '507f1f77bcf86cd799439011'
    const hits = [{ job_id, score: 1 }]
    if (failed === 'semantic') {
      jest.mocked(semanticJobSearchService.search).mockRejectedValueOnce(new Error('offline'))
      jest.mocked(lexicalJobSearchService.search).mockResolvedValueOnce(hits)
    } else {
      jest.mocked(semanticJobSearchService.search).mockResolvedValueOnce({ hits, embeddingElapsedMs: 1, semanticSearchElapsedMs: 1 })
      jest.mocked(lexicalJobSearchService.search).mockRejectedValueOnce(new Error('offline'))
    }
    mockAggregate.mockReturnValueOnce({ toArray: async () => [{ _id: job_id, title: 'Backend' }] })
    const result = await publicJobSearchService.searchForChat({ q: 'Backend', page: 1, limit: 5 })
    expect(result.items).toHaveLength(1)
  })

  it('does not report a successful empty search when both branches fail', async () => {
    jest.mocked(semanticJobSearchService.search).mockRejectedValueOnce(new Error('offline'))
    jest.mocked(lexicalJobSearchService.search).mockRejectedValueOnce(new Error('offline'))
    await expect(publicJobSearchService.searchForChat({ q: 'Backend', page: 1, limit: 5 }))
      .rejects.toThrow('Job search services unavailable')
  })
})
