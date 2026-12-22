import { ObjectId } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { UserRole } from '../src/constants/enums'

const mockJob = jest.fn()
const mockOwner = jest.fn()
const mockUpdate = jest.fn()
const mockSet = jest.fn()
jest.mock('../src/configs/database.config', () => ({
  __esModule: true,
  default: { jobs: { findOne: mockJob, updateOne: mockUpdate }, companies: { findOne: mockOwner } }
}))
jest.mock('../src/configs/redis.config', () => ({
  __esModule: true,
  default: { getInstance: () => ({ set: mockSet }) }
}))
import { recordJobView } from '../src/controllers/client/job-view.controller'

const jobId = new ObjectId()
const userId = new ObjectId().toHexString()
const guest = randomUUID()
const view = (extra = {}) => recordJobView(
  { params: { jobId: jobId.toHexString() }, headers: {}, cookies: { job_view_guest: guest }, ...extra } as any,
  { json: jest.fn(), status: jest.fn().mockReturnThis() } as any
)

beforeEach(() => {
  jest.resetAllMocks()
  mockJob.mockResolvedValue({ _id: jobId, company_id: new ObjectId() })
  mockUpdate.mockResolvedValue({ modifiedCount: 1 })
  mockSet.mockResolvedValue('OK')
})

test('deduplicates per guest and job for 30 minutes without changing the job update date', async () => {
  await view()
  mockSet.mockResolvedValue(null)
  await view()
  expect(mockSet).toHaveBeenCalledWith(`job-view:${jobId}:guest:${guest}`, '1', 'EX', 1800, 'NX')
  expect(mockUpdate).toHaveBeenCalledTimes(1)
  expect(mockUpdate).toHaveBeenCalledWith(expect.objectContaining({
    _id: jobId, status: 'open', moderation_status: 'active', expired_at: { $gt: expect.any(Date) }
  }), { $inc: { view_count: 1 } })
})
test('uses verified account instead of guest identity', async () => {
  await view({ decodeToken: { userId, role: UserRole.CANDIDATE } })
  expect(mockSet).toHaveBeenCalledWith(`job-view:${jobId}:user:${userId}`, '1', 'EX', 1800, 'NX')
})
test('ignores missing jobs, owners, admins and invalid auth', async () => {
  mockJob.mockResolvedValueOnce(null)
  await view()
  mockOwner.mockResolvedValueOnce({ _id: new ObjectId() })
  await view({ decodeToken: { userId, role: UserRole.EMPLOYER } })
  await view({ decodeToken: { userId, role: UserRole.ADMIN } })
  await view({ cookies: { job_view_admin: '1', job_view_guest: guest } })
  await view({ headers: { authorization: 'Bearer invalid' } })
  expect(mockSet).not.toHaveBeenCalled()
  expect(mockUpdate).not.toHaveBeenCalled()
})
