import { ObjectId } from 'mongodb'
import { Request, Response } from 'express'

const mockFindOne = jest.fn()
const mockUpdate = jest.fn()
const mockAudit = jest.fn()

jest.mock('../src/configs/database.config.js', () => ({
  __esModule: true, default: { jobs: { findOne: mockFindOne } }
}))
jest.mock('../src/services/admin/job.service.js', () => ({
  __esModule: true, default: { updateModerationStatus: mockUpdate }
}))
jest.mock('../src/services/admin/audit-log.service.js', () => ({
  __esModule: true, default: { create: mockAudit }
}))

import { moderateAdminJobsBatchValidator } from '../src/validators/admin/job.validator.js'
import { moderateAdminJobsBatchController } from '../src/controllers/admin/job.controller.js'

const ids = ['507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012']
describe('admin job batch moderation', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    mockAudit.mockResolvedValue({})
  })

  it('validates IDs, count, duplicate IDs and block reason', () => {
    for (const body of [
      { ids: [], moderation_status: 'active' },
      { ids: [ids[0], ids[0].toUpperCase()], moderation_status: 'active' },
      { ids: ['invalid'], moderation_status: 'active' },
      { ids, moderation_status: 'blocked' },
      { ids, moderation_status: 'blocked', blocked_reason: ' ' },
      { ids: Array(16).fill(ids[0]), moderation_status: 'active' }
    ]) expect(moderateAdminJobsBatchValidator.safeParse({ body }).success).toBe(false)
    expect(moderateAdminJobsBatchValidator.safeParse({ body: { ids, moderation_status: 'blocked', blocked_reason: 'Review' } }).success).toBe(true)
  })

  it('reports partial success and audits each ID without changing job expiry/status', async () => {
    mockFindOne.mockResolvedValueOnce({ _id: new ObjectId(ids[0]), title: 'Test', moderation_status: 'blocked' }).mockResolvedValueOnce(null)
    mockUpdate.mockResolvedValue({ _id: new ObjectId(ids[0]) })
    const json = jest.fn()
    await moderateAdminJobsBatchController({
      body: { ids, moderation_status: 'active' }, user: { _id: new ObjectId() }
    } as unknown as Request, { json } as unknown as Response)
    expect(mockUpdate).toHaveBeenCalledTimes(1)
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('expired_at')
    expect(mockUpdate.mock.calls[0][0]).not.toHaveProperty('status')
    expect(mockAudit).toHaveBeenCalledTimes(2)
    expect(json.mock.calls[0][0].data.results.map((row: { success: boolean }) => row.success)).toEqual([true, false])
  })

  it('continues after an indexing/update failure', async () => {
    mockFindOne.mockResolvedValue({ title: 'Test', moderation_status: 'active' })
    mockUpdate.mockRejectedValueOnce(new Error('index failure')).mockResolvedValueOnce({})
    const json = jest.fn()
    await moderateAdminJobsBatchController({
      body: { ids, moderation_status: 'blocked', blocked_reason: 'Review' }, user: { _id: new ObjectId() }
    } as unknown as Request, { json } as unknown as Response)
    expect(json.mock.calls[0][0].data.results.map((row: { success: boolean }) => row.success)).toEqual([false, true])
  })
})
