import { ObjectId } from 'mongodb'
import { JobModerationStatus, JobStatus } from '~/constants/enums.js'
import logger from '~/configs/logger.config.js'
import Job from '~/models/schema/client/jobs.schema.js'
import gorseClient, { GorseFeedback, GorseItem } from './gorse.client.js'

function publicJob(job: Job) {
  return (
    job.status === JobStatus.OPEN &&
    job.moderation_status === JobModerationStatus.ACTIVE &&
    Boolean(job.published_at) &&
    job.expired_at > new Date()
  )
}

function jobToItem(job: Job, id = job._id): GorseItem | null {
  if (!id) return null
  const categories = [...(job.category_ids || []).map((category) => String(category)), job.job_type, job.level].filter(
    Boolean
  )

  return {
    ItemId: String(id),
    IsHidden: !publicJob(job),
    Categories: [...new Set(categories)],
    Timestamp: (job.published_at || job.created_at || new Date()).toISOString(),
    Labels: {
      job_type: job.job_type,
      level: job.level,
      location: job.location
    },
    Comment: [job.title, ...(job.skills || []), job.description].filter(Boolean).join(' ').slice(0, 12000)
  }
}

class RecsysSyncService {
  private async fire(operation: string, callback: () => Promise<unknown>) {
    try {
      await callback()
    } catch (error) {
      logger.warn({ err: error, operation }, 'Gorse synchronization failed')
    }
  }

  async syncJob(job: Job, id = job._id) {
    const item = jobToItem(job, id)
    if (!item) return
    await this.fire('item', () => gorseClient.upsertItem(item))
  }

  async recordFeedback(userId: ObjectId | string, jobId: ObjectId | string, feedbackType: 'read' | 'save' | 'apply') {
    const feedback: GorseFeedback = {
      FeedbackType: feedbackType,
      UserId: String(userId),
      ItemId: String(jobId),
      Value: 1,
      Timestamp: new Date().toISOString()
    }
    await this.fire(`feedback:${feedbackType}`, () => gorseClient.putFeedback(feedback))
  }

  async removeFeedback(userId: ObjectId | string, jobId: ObjectId | string, feedbackType: 'save') {
    await this.fire(`feedback-remove:${feedbackType}`, () =>
      gorseClient.deleteFeedback(feedbackType, String(userId), String(jobId))
    )
  }
}

const recsysSyncService = new RecsysSyncService()
export default recsysSyncService
