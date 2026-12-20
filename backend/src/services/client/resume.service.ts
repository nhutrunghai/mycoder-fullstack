import { ObjectId } from 'mongodb'
import { StatusCodes } from 'http-status-codes'
import databaseService from '~/configs/database.config.js'
import { ResumeStatus } from '~/constants/enums.js'
import UserMessages from '~/constants/messages/index.js'
import { AppError } from '~/errors/app-error.js'
import Resume, { ResumeIndexing, ResumeIndexingStatus } from '~/models/schema/client/resumes.schema.js'
import uploadThingProvider from '~/providers/uploadthing.provider.js'
import resumeIngestionService from '~/services/chat/ingestion/resume-ingestion.service.js'
import resumeIndexService from '~/services/chat/indexing/resume-index.service.js'
import logger from '~/configs/logger.config.js'

const MAX_RESUMES_PER_CANDIDATE = 5

type CreateResumePayload = {
  title: string
  cv_url: string
  resume_file_key: string
  file_type: 'PDF' | 'DOC' | 'DOCX'
  file_size_bytes: number
  is_default?: boolean
}

type ResumeIndexingUpdate = {
  status: ResumeIndexingStatus
  chunks_indexed: number
  error?: string
  started_at?: Date
  completed_at?: Date
}

class ResumeService {
  async createResume(userId: string, payload: CreateResumePayload) {
    const candidateId = new ObjectId(userId)
    const currentCount = await databaseService.resumes.countDocuments({
      candidate_id: candidateId,
      status: ResumeStatus.ACTIVE
    })

    await databaseService.users.updateOne(
      { _id: candidateId, resume_count: { $exists: false } },
      { $set: { resume_count: currentCount } }
    )

    const reservation = await databaseService.users.updateOne(
      { _id: candidateId, resume_count: { $lt: MAX_RESUMES_PER_CANDIDATE } },
      { $inc: { resume_count: 1 } }
    )

    if (reservation.modifiedCount !== 1) {
      await this.deleteUnstoredUpload(payload.resume_file_key)
      throw new AppError({
        statusCode: StatusCodes.CONFLICT,
        message: UserMessages.RESUME_MAX_COUNT_REACHED
      })
    }

    const newResume = new Resume({
      candidate_id: candidateId,
      title: payload.title,
      cv_url: payload.cv_url,
      resume_file_key: payload.resume_file_key,
      file_type: payload.file_type,
      file_size_bytes: payload.file_size_bytes,
      is_default: false,
      status: ResumeStatus.ACTIVE
    })

    let result
    try {
      result = await databaseService.resumes.insertOne(newResume)
    } catch (error) {
      await databaseService.users.updateOne({ _id: candidateId, resume_count: { $gt: 0 } }, { $inc: { resume_count: -1 } })
      await this.deleteUnstoredUpload(payload.resume_file_key)
      throw error
    }

    const savedResume = new Resume({
      ...newResume,
      _id: result.insertedId
    })

    if (payload.is_default) {
      await this.setDefaultResumeInDatabase(candidateId, result.insertedId)
      newResume.is_default = true
      savedResume.is_default = true
    }

    this.runResumeIngestionInBackground(savedResume, {
      shouldSyncDefaultMetadata: Boolean(payload.is_default)
    })

    return {
      insertedId: result.insertedId,
      resume: newResume,
      resume_indexing: newResume.indexing
    }
  }

  private async deleteUnstoredUpload(fileKey: string) {
    try {
      await uploadThingProvider.deleteFile(fileKey)
    } catch (error) {
      logger.error({ err: error, file_key: fileKey }, 'Failed to clean up an unreferenced resume upload')
    }
  }

  async updateResumeIndexingState(
    candidateId: ObjectId,
    resumeId: ObjectId,
    update: ResumeIndexingUpdate
  ): Promise<ResumeIndexing> {
    const now = new Date()
    const indexing: ResumeIndexing = {
      status: update.status,
      chunks_indexed: Math.max(0, update.chunks_indexed),
      updated_at: now
    }

    if (update.error) {
      indexing.error = update.error
    }

    if (update.started_at) {
      indexing.started_at = update.started_at
    }

    if (update.completed_at) {
      indexing.completed_at = update.completed_at
    }

    await databaseService.resumes.updateOne(
      {
        _id: resumeId,
        candidate_id: candidateId
      },
      {
        $set: {
          indexing,
          updated_at: now
        }
      }
    )

    return indexing
  }

  async getMyResumes(userId: string) {
    const candidateId = new ObjectId(userId)
    const [resumes, applicationCounts] = await Promise.all([
      databaseService.resumes
        .find(
        {
          candidate_id: candidateId,
          status: ResumeStatus.ACTIVE
        },
        {
          sort: {
            is_default: -1,
            updated_at: -1
          }
        }
        )
        .toArray(),
      databaseService.jobApplications
        .aggregate<{ _id: string; count: number }>([
          { $match: { candidate_id: candidateId, 'resume_snapshot.cv_url': { $type: 'string' } } },
          { $group: { _id: '$resume_snapshot.cv_url', count: { $sum: 1 } } }
        ])
        .toArray()
    ])
    const countsByUrl = new Map(applicationCounts.map((item) => [item._id, item.count]))
    const enrichedResumes = resumes.map((resume) => ({
      ...resume,
      used_in_applications: countsByUrl.get(resume.cv_url) || 0
    }))
    const knownSizeResumes = enrichedResumes.filter((resume) => Number.isFinite(resume.file_size_bytes))

    return {
      resumes: enrichedResumes,
      max_count: MAX_RESUMES_PER_CANDIDATE,
      total_size_bytes: knownSizeResumes.reduce((total, resume) => total + (resume.file_size_bytes || 0), 0),
      file_size_known_count: knownSizeResumes.length
    }
  }

  async setDefaultResume(userId: string, resumeId: string) {
    const resume = await this.getResumeDetail(userId, resumeId)
    await this.promoteDefaultResume(resume.candidate_id, resume._id as ObjectId)
    return this.getResumeDetail(userId, resumeId)
  }

  async getResumeDetail(userId: string, resumeId: string) {
    const resume = await databaseService.resumes.findOne({
      _id: new ObjectId(resumeId),
      candidate_id: new ObjectId(userId),
      status: ResumeStatus.ACTIVE
    })

    if (!resume) {
      throw new AppError({
        statusCode: StatusCodes.NOT_FOUND,
        message: UserMessages.RESUME_NOT_FOUND
      })
    }

    return resume
  }

  async getDefaultResume(userId: string) {
    const candidateId = new ObjectId(userId)
    const defaultResume = await databaseService.resumes.findOne({
      candidate_id: candidateId,
      status: ResumeStatus.ACTIVE,
      is_default: true
    })

    if (defaultResume) {
      return defaultResume
    }

    const latestActiveResume = await this.getLatestActiveResume(candidateId)
    if (latestActiveResume) {
      return latestActiveResume
    }

    throw new AppError({
      statusCode: StatusCodes.NOT_FOUND,
      message: UserMessages.RESUME_NOT_FOUND
    })
  }

  private async getLatestActiveResume(candidateId: ObjectId, excludeResumeId?: ObjectId) {
    const query: {
      candidate_id: ObjectId
      status: ResumeStatus
      _id?: {
        $ne: ObjectId
      }
    } = {
      candidate_id: candidateId,
      status: ResumeStatus.ACTIVE
    }

    if (excludeResumeId) {
      query._id = {
        $ne: excludeResumeId
      }
    }

    return databaseService.resumes.findOne(query, {
      sort: {
        updated_at: -1
      }
    })
  }

  private async promoteDefaultResume(candidateId: ObjectId, resumeId: ObjectId) {
    await this.setDefaultResumeInDatabase(candidateId, resumeId)
    await resumeIndexService.syncCandidateDefaultResume(String(candidateId), String(resumeId))
  }

  private async setDefaultResumeInDatabase(candidateId: ObjectId, resumeId: ObjectId) {
    const now = new Date()

    await databaseService.resumes.updateMany(
      { candidate_id: candidateId, status: ResumeStatus.ACTIVE, is_default: true },
      { $set: { is_default: false, updated_at: now } }
    )

    await databaseService.resumes.updateOne(
      { _id: resumeId, candidate_id: candidateId, status: ResumeStatus.ACTIVE },
      { $set: { is_default: true, updated_at: now } }
    )
  }

  private runResumeIngestionInBackground(
    resume: Resume,
    options: {
      shouldSyncDefaultMetadata: boolean
    }
  ) {
    void (async () => {
      const startedAt = new Date()
      await this.updateResumeIndexingState(resume.candidate_id, resume._id as ObjectId, {
        status: 'processing',
        chunks_indexed: 0,
        started_at: startedAt
      })

      try {
        const resumeIndexing = await resumeIngestionService.ingestResume(resume)
        const completedAt = new Date()

        if (resumeIndexing.status === 'completed') {
          await this.updateResumeIndexingState(resume.candidate_id, resume._id as ObjectId, {
            status: 'completed',
            chunks_indexed: resumeIndexing.chunks_indexed,
            started_at: startedAt,
            completed_at: completedAt
          })

          if (options.shouldSyncDefaultMetadata) {
            await resumeIndexService.syncCandidateDefaultResume(String(resume.candidate_id), String(resume._id))
          }

          return
        }

        await this.updateResumeIndexingState(resume.candidate_id, resume._id as ObjectId, {
          status: 'failed',
          chunks_indexed: resumeIndexing.chunks_indexed,
          error: resumeIndexing.error || 'Unable to process resume PDF.',
          started_at: startedAt,
          completed_at: completedAt
        })
      } catch (error) {
        await this.updateResumeIndexingState(resume.candidate_id, resume._id as ObjectId, {
          status: 'failed',
          chunks_indexed: 0,
          error: 'Unable to process resume PDF.',
          started_at: startedAt,
          completed_at: new Date()
        })

        throw error
      }
    })().catch((error) => {
      logger.error(
        {
          err: error,
          resume_id: resume._id ? String(resume._id) : null,
          candidate_id: String(resume.candidate_id)
        },
        'Background resume ingestion failed'
      )
    })
  }

  async getResumeForChat(userId: string, resumeId?: string) {
    if (resumeId) {
      return this.getResumeDetail(userId, resumeId)
    }

    return this.getDefaultResume(userId)
  }

  async deleteResume(userId: string, resumeId: string) {
    const resume = await this.getResumeDetail(userId, resumeId)
    const candidateId = new ObjectId(userId)
    const wasDefault = Boolean(resume.is_default)

    await databaseService.resumes.deleteOne({
      _id: resume._id,
      candidate_id: candidateId
    })
    await databaseService.users.updateOne(
      { _id: candidateId, resume_count: { $gt: 0 } },
      { $inc: { resume_count: -1 } }
    )

    await resumeIndexService.deleteResumeChunks(String(resume.candidate_id), String(resume._id))

    if (wasDefault) {
      const nextDefaultResume = await this.getLatestActiveResume(candidateId, resume._id)

      if (nextDefaultResume?._id) {
        await this.promoteDefaultResume(candidateId, nextDefaultResume._id)
      } else {
        await resumeIndexService.clearCandidateDefaultChunks(String(candidateId))
      }
    }

    if (resume.resume_file_key) {
      await uploadThingProvider.deleteFile(resume.resume_file_key)
    }

    return resume
  }
}

const resumeService = new ResumeService()
export default resumeService
