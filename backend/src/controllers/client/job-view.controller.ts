import { randomUUID } from 'node:crypto'
import { Request, Response, NextFunction } from 'express'
import { ObjectId } from 'mongodb'
import databaseService from '~/configs/database.config'
import RedisService from '~/configs/redis.config'
import { JobModerationStatus, JobStatus, UserRole } from '~/constants/enums'
import recsysSyncService from '~/services/recsys/recsys-sync.service.js'

const cookieName = 'job_view_guest'
const guestIdPattern = /^[a-f0-9-]{36}$/i

export function setJobViewerCookie(req: Request, res: Response, next: NextFunction) {
  res.set('Cache-Control', 'private, no-store')
  if (!guestIdPattern.test(req.cookies?.[cookieName] ?? '')) {
    res.cookie(cookieName, randomUUID(), {
      path: '/api/v1/jobs', httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge: 30 * 86400000
    })
  }
  next()
}

export async function recordJobView(req: Request, res: Response) {
  const user = req.decodeToken
  const skip = () => res.json({ counted: false })
  if (req.cookies?.job_view_admin || user?.role === UserRole.ADMIN || (req.headers.authorization && !user)) return skip()
  const guest = req.cookies?.[cookieName]
  if (!user && !guestIdPattern.test(guest ?? '')) return skip()

  const filter = {
    _id: new ObjectId(req.params.jobId as string),
    status: JobStatus.OPEN, moderation_status: JobModerationStatus.ACTIVE,
    published_at: { $type: 'date' as const }, expired_at: { $gt: new Date() }
  }
  const job = await databaseService.jobs.findOne(filter, { projection: { company_id: 1 } })
  if (!job) return res.status(404).json({ message: 'Không tìm thấy tin tuyển dụng.' })
  if (user?.role === UserRole.EMPLOYER && await databaseService.companies.findOne(
    { _id: job.company_id, user_id: new ObjectId(user.userId) }, { projection: { _id: 1 } }
  )) return skip()

  const redis = RedisService.getInstance()
  const key = `job-view:${job._id}:${user ? `user:${user.userId}` : `guest:${guest}`}`
  if (!await redis.set(key, '1', 'EX', 1800, 'NX')) return skip()
  const result = await databaseService.jobs.updateOne(filter, { $inc: { view_count: 1 } })
  if (result.modifiedCount === 1 && user?.role === UserRole.CANDIDATE) {
    recsysSyncService.recordFeedback(user.userId, job._id, 'read')
  }
  return res.json({ counted: result.modifiedCount === 1 })
}
