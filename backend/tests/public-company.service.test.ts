import { ObjectId } from 'mongodb'

const mockFindOne = jest.fn()
const mockFind = jest.fn()
const mockCountDocuments = jest.fn()
const mockSort = jest.fn()
const mockSkip = jest.fn()
const mockLimit = jest.fn()
const mockToArray = jest.fn()
const mockDistinct = jest.fn()
const mockCategoryFind = jest.fn()
const mockCategorySort = jest.fn()
const mockCategoryToArray = jest.fn()
const mockPromotionFind = jest.fn()
const mockPromotionToArray = jest.fn()
const mockAggregate = jest.fn()
const mockAggregateToArray = jest.fn()

jest.mock('../src/configs/database.config', () => ({
  __esModule: true,
  default: {
    companies: { findOne: mockFindOne, collectionName: 'companies' },
    jobs: { find: mockFind, countDocuments: mockCountDocuments, distinct: mockDistinct, aggregate: mockAggregate, collectionName: 'jobs' },
    jobCategories: { find: mockCategoryFind },
    jobPromotions: { find: mockPromotionFind }
  }
}))
jest.mock('../src/providers/uploadthing.provider', () => ({ __esModule: true, default: {} }))

import publicCompanyService from '../src/services/client/public-company.service'

const companyId = '69cf3265e459468bd3676fd0'

describe('public company profile', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockFindOne.mockResolvedValue({ _id: new ObjectId(companyId), company_name: 'Studio', verified: true })
    mockFind.mockReturnValue({ sort: mockSort })
    mockSort.mockReturnValue({ skip: mockSkip })
    mockSkip.mockReturnValue({ limit: mockLimit })
    mockLimit.mockReturnValue({ toArray: mockToArray })
    mockToArray.mockResolvedValue([{ _id: new ObjectId() }])
    mockCountDocuments.mockResolvedValue(11)
    mockDistinct.mockResolvedValue(['Ha Noi', 'Ho Chi Minh'])
    mockCategoryFind.mockReturnValue({ sort: mockCategorySort })
    mockCategorySort.mockReturnValue({ toArray: mockCategoryToArray })
    mockCategoryToArray.mockResolvedValue([])
    mockPromotionFind.mockReturnValue({ toArray: mockPromotionToArray })
    mockPromotionToArray.mockResolvedValue([])
    mockAggregate.mockReturnValue({ toArray: mockAggregateToArray })
    mockAggregateToArray.mockResolvedValue([])
  })

  it('ranks verified companies by all currently public jobs before taking the top six', async () => {
    await publicCompanyService.getShowcase()
    const pipeline = mockAggregate.mock.calls[0][0]
    expect(pipeline[0].$match).toMatchObject({
      status: 'open',
      moderation_status: 'active',
      published_at: { $lte: expect.any(Date) },
      expired_at: { $gt: expect.any(Date) }
    })
    expect(pipeline[0].$match.published_at.$lte).toEqual(pipeline[0].$match.expired_at.$gt)
    expect(pipeline[1].$group.total_jobs).toEqual({ $sum: 1 })
    expect(pipeline[1].$group.category_ids).toEqual({ $addToSet: '$category_ids' })
    expect(pipeline[2].$lookup.pipeline[0]).toEqual({ $match: { verified: true } })
    expect(pipeline[4]).toEqual({ $sort: { total_jobs: -1, _id: 1 } })
    expect(pipeline[5]).toEqual({ $limit: 6 })
    expect(pipeline[6].$lookup.pipeline[0]).toEqual({ $match: pipeline[0].$match })
    expect(pipeline[6].$lookup.pipeline[2]).toEqual({ $limit: 4 })
    expect(pipeline.at(-1).$project.category_ids).toBe(1)
  })

  it('does not expose missing or unverified company profiles', async () => {
    expect(await publicCompanyService.getProfile('invalid', 1, 8)).toBeNull()
    expect(mockFindOne).not.toHaveBeenCalled()

    mockFindOne.mockResolvedValueOnce(null)
    expect(await publicCompanyService.getProfile(companyId, 1, 8)).toBeNull()
    mockFindOne.mockResolvedValueOnce({ _id: new ObjectId(companyId), verified: false })
    expect(await publicCompanyService.getProfile(companyId, 1, 8)).toBeNull()
    expect(mockFind).not.toHaveBeenCalled()
  })

  it('pages only active, published and unexpired jobs of this company', async () => {
    const result = await publicCompanyService.getProfile(companyId, 2, 8)
    expect(mockFindOne).toHaveBeenCalledWith(
      { _id: new ObjectId(companyId) },
      expect.objectContaining({ projection: expect.objectContaining({ company_name: 1, description: 1 }) })
    )
    const match = mockFind.mock.calls[0][0]
    expect(match).toMatchObject({
      company_id: new ObjectId(companyId),
      status: 'open',
      moderation_status: 'active',
      published_at: { $lte: expect.any(Date) }
    })
    expect(match.expired_at.$gt).toEqual(match.published_at.$lte)
    expect(mockFind.mock.calls[0][1].projection).not.toHaveProperty('description')
    expect(mockSort).toHaveBeenCalledWith({ published_at: -1, _id: -1 })
    expect(mockSkip).toHaveBeenCalledWith(8)
    expect(mockLimit).toHaveBeenCalledWith(8)
    expect(mockCountDocuments).toHaveBeenCalledWith(match)
    expect(result?.pagination).toEqual({ page: 2, limit: 8, total: 11, total_pages: 2 })
    expect(result?.total_jobs).toBe(11)
    expect(mockDistinct).toHaveBeenCalledWith('location', match)
  })

  it('filters before pagination, escapes search syntax, and keeps company-wide counts and locations', async () => {
    mockCountDocuments.mockResolvedValueOnce(2).mockResolvedValueOnce(11)
    const result = await publicCompanyService.getProfile(companyId, 1, 8, { q: ' C++ ', location: 'Ha Noi' })
    const match = mockFind.mock.calls[0][0]
    expect(match.$or).toEqual([
      { title: { $regex: 'C\\+\\+', $options: 'i' } },
      { skills: { $regex: 'C\\+\\+', $options: 'i' } }
    ])
    expect(match.location).toEqual({ $regex: 'Ha Noi', $options: 'i' })
    expect(mockCountDocuments).toHaveBeenNthCalledWith(1, match)
    const unfiltered = mockCountDocuments.mock.calls[1][0]
    expect(unfiltered).not.toHaveProperty('$or')
    expect(unfiltered).not.toHaveProperty('location')
    expect(unfiltered.company_id).toEqual(new ObjectId(companyId))
    expect(mockDistinct).toHaveBeenCalledWith('location', unfiltered)
    expect(result?.total_jobs).toBe(11)
    expect(result?.pagination.total).toBe(2)
  })

  it('marks only returned jobs with a current promotion of this company', async () => {
    const promotedId = new ObjectId()
    const normalId = new ObjectId()
    mockToArray.mockResolvedValue([{ _id: promotedId }, { _id: normalId }])
    mockPromotionToArray.mockResolvedValue([{ job_id: promotedId }])
    const result = await publicCompanyService.getProfile(companyId, 1, 8)
    const promotionMatch = mockPromotionFind.mock.calls[0][0]
    expect(promotionMatch).toMatchObject({
      company_id: new ObjectId(companyId),
      job_id: { $in: [promotedId, normalId] },
      status: { $in: ['active', 'scheduled'] },
      starts_at: { $lte: expect.any(Date) },
      ends_at: { $gt: expect.any(Date) }
    })
    expect(promotionMatch.starts_at.$lte).toEqual(promotionMatch.ends_at.$gt)
    expect(result?.jobs.map((job) => job.promotion.is_active)).toEqual([true, false])
  })

  it('returns an empty filtered result without querying promotions', async () => {
    mockToArray.mockResolvedValue([])
    mockCountDocuments.mockResolvedValueOnce(0).mockResolvedValueOnce(11)
    const result = await publicCompanyService.getProfile(companyId, 1, 8, { q: 'missing' })
    expect(result?.jobs).toEqual([])
    expect(result?.pagination.total_pages).toBe(0)
    expect(result?.total_jobs).toBe(11)
    expect(mockPromotionFind).not.toHaveBeenCalled()
  })

  it('filters jobs by a company category and returns only categories used by its public jobs', async () => {
    const categoryId = new ObjectId()
    mockDistinct.mockImplementation(async (field: string) => (
      field === 'location' ? ['Ha Noi'] : [categoryId]
    ))
    mockCountDocuments.mockResolvedValueOnce(3).mockResolvedValueOnce(11)
    mockCategoryToArray.mockResolvedValue([{ _id: categoryId, name: 'Backend', slug: 'backend' }])

    const result = await publicCompanyService.getProfile(companyId, 1, 8, { categoryId: categoryId.toString() })
    const match = mockFind.mock.calls[0][0]

    expect(match.category_ids).toEqual(categoryId)
    expect(mockCountDocuments).toHaveBeenNthCalledWith(1, match)
    expect(mockCountDocuments).toHaveBeenNthCalledWith(2, {
      company_id: new ObjectId(companyId),
      status: 'open',
      moderation_status: 'active',
      published_at: { $lte: expect.any(Date) },
      expired_at: { $gt: expect.any(Date) }
    })
    expect(mockDistinct).toHaveBeenCalledWith('category_ids', expect.objectContaining({
      company_id: new ObjectId(companyId)
    }))
    expect(mockCategoryFind).toHaveBeenCalledWith(
      { _id: { $in: [categoryId] }, is_active: { $ne: false } },
      { projection: { name: 1, slug: 1 } }
    )
    expect(result?.categories).toEqual([{ id: categoryId.toString(), name: 'Backend', slug: 'backend' }])
    expect(result?.total_jobs).toBe(11)
  })
})
