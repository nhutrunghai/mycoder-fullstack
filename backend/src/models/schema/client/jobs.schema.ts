import { ObjectId } from 'mongodb'
import { JobLevel, JobModerationStatus, JobStatus, JobType } from '~/constants/enums.js'

export interface SalaryType {
  min?: number
  max?: number
  currency: 'VND' | 'USD'
  is_negotiable?: boolean
}

interface JobTypeSchema {
  _id?: ObjectId
  company_id: ObjectId
  title: string
  description: string
  requirements: string
  benefits: string
  salary: SalaryType
  location: string
  job_type: JobType
  level: JobLevel
  category_ids: ObjectId[]
  skills: string[]
  quantity: number
  expired_at: Date
  status?: JobStatus
  moderation_status?: JobModerationStatus
  blocked_reason?: string
  blocked_at?: Date
  blocked_by?: ObjectId
  published_at?: Date
  created_at?: Date
  updated_at?: Date
}

export default class Job {
  view_count?: number
  _id?: ObjectId
  company_id: ObjectId
  title: string
  description: string
  requirements: string
  benefits: string
  salary: SalaryType
  location: string
  job_type: JobType
  level: JobLevel
  category_ids: ObjectId[]
  skills: string[]
  quantity: number
  expired_at: Date
  status?: JobStatus
  moderation_status?: JobModerationStatus
  blocked_reason?: string
  blocked_at?: Date
  blocked_by?: ObjectId
  published_at?: Date
  created_at?: Date
  updated_at?: Date

  constructor(job: JobTypeSchema) {
    const date = new Date()

    this._id = job._id
    this.view_count = 0
    this.company_id = job.company_id
    this.title = job.title
    this.description = job.description
    this.requirements = job.requirements
    this.benefits = job.benefits
    this.salary = {
      min: job.salary.min,
      max: job.salary.max,
      currency: job.salary.currency,
      is_negotiable: job.salary.is_negotiable ?? false
    }
    this.location = job.location
    this.job_type = job.job_type
    this.level = job.level
    this.category_ids = job.category_ids || []
    this.skills = job.skills || []
    this.quantity = job.quantity
    this.expired_at = job.expired_at
    this.status = job.status || JobStatus.DRAFT
    this.moderation_status = job.moderation_status || JobModerationStatus.ACTIVE
    this.blocked_reason = job.blocked_reason
    this.blocked_at = job.blocked_at
    this.blocked_by = job.blocked_by
    this.published_at = job.published_at
    this.created_at = job.created_at || date
    this.updated_at = job.updated_at || date
  }
}
