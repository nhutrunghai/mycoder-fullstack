import { Document, ObjectId } from 'mongodb'
import escapeRegExp from 'lodash/escapeRegExp'
import { JobApplicationStatus, JobLevel } from '~/constants/enums'
import databaseService from '~/configs/database.config'
import Company from '~/models/schema/client/companies.schema'
import JobApplication from '~/models/schema/client/jobApplications.schema'
import Job from '~/models/schema/client/jobs.schema'

type AppliedJobListItem = {
  _id?: ObjectId
  status?: JobApplicationStatus
  applied_at?: Date
  updated_at?: Date
  job: {
    _id?: ObjectId
    title: string
    location: string
    salary: Job['salary']
    expired_at: Date
    status?: Job['status']
  }
  company: {
    _id?: ObjectId
    company_name: string
    logo?: Company['logo']
  }
}

class JobApplicationService {
  async createJobApplication(data: JobApplication) {
    return databaseService.jobApplications.insertOne(data)
  }

  async reapplyWithdrawnJobApplication({
    applicationId,
    resumeSnapshot,
    coverLetter
  }: {
    applicationId: ObjectId
    resumeSnapshot: JobApplication['resume_snapshot']
    coverLetter?: string
  }) {
    const now = new Date()

    return databaseService.jobApplications.findOneAndUpdate(
      { _id: applicationId, status: JobApplicationStatus.WITHDRAWN },
      {
        $set: {
          resume_snapshot: resumeSnapshot,
          cover_letter: coverLetter,
          status: JobApplicationStatus.SUBMITTED,
          applied_at: now,
          updated_at: now
        }
      },
      {
        returnDocument: 'after'
      }
    )
  }

  async getCompanyJobApplications({
    jobId,
    status,
    page,
    limit
  }: {
    jobId: ObjectId
    status?: JobApplicationStatus
    page: number
    limit: number
  }) {
    const query: {
      job_id: ObjectId
      status?: JobApplicationStatus
    } = {
      job_id: jobId
    }

    if (status) {
      query.status = status
    }

    const [applications, total] = await Promise.all([
      databaseService.jobApplications
        .find(query)
        .sort({ applied_at: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      databaseService.jobApplications.countDocuments(query)
    ])

    return {
      applications,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit)
      }
    }
  }

  async updateCompanyApplicationStatus({
    applicationId,
    companyId,
    previousStatus,
    status
  }: {
    applicationId: ObjectId
    companyId: ObjectId
    previousStatus: JobApplicationStatus
    status: JobApplicationStatus
  }) {
    return databaseService.jobApplications.findOneAndUpdate(
      { _id: applicationId, company_id: companyId, status: previousStatus },
      {
        $set: {
          status,
          updated_at: new Date()
        }
      },
      {
        returnDocument: 'after'
      }
    )
  }

  async listCompanyApplications(companyId: ObjectId, page: number, limit: number, keyword: string,
    status?: JobApplicationStatus | 'ended', jobId?: string, level?: JobLevel) {
    const statuses = status === 'ended'
      ? [JobApplicationStatus.WITHDRAWN, JobApplicationStatus.REJECTED]
      : status ? [status] : []
    const jobs = await databaseService.jobs.find({ company_id: companyId }, { projection: { title: 1 } }).sort({ title: 1 }).toArray()
    const pattern = new RegExp(escapeRegExp(keyword), 'i')
    const [result] = await databaseService.jobApplications.aggregate([
      { $match: { company_id: companyId, ...(jobId && { job_id: new ObjectId(jobId) }) } },
      { $lookup: { from: databaseService.jobs.collectionName, localField: 'job_id', foreignField: '_id', as: 'job', pipeline: [{ $project: { title: 1, level: 1, location: 1, job_type: 1 } }] } },
      { $unwind: '$job' },
      ...(level ? [{ $match: { 'job.level': level } }] : []),
      { $lookup: { from: databaseService.users.collectionName, localField: 'candidate_id', foreignField: '_id', as: 'account', pipeline: [{ $project: { email: 1 } }] } },
      { $set: { 'resume_snapshot.email': { $ifNull: ['$resume_snapshot.email', { $first: '$account.email' }] } } },
      ...(keyword ? [{ $match: { $or: ['job.title', 'resume_snapshot.full_name', 'resume_snapshot.phone', 'resume_snapshot.email'].map(field => ({ [field]: pattern })) } }] : []),
      { $facet: {
        counts: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
        applications: [
          ...(statuses.length ? [{ $match: { status: { $in: statuses } } }] : []),
          { $sort: { applied_at: -1, _id: -1 } }, { $skip: (page - 1) * limit }, { $limit: limit },
          { $project: { job: 1, candidate_id: 1, status: 1, applied_at: 1, updated_at: 1, 'resume_snapshot.email': 1, 'resume_snapshot.phone': 1, 'resume_snapshot.full_name': 1, 'resume_snapshot.cv_url': 1 } }
        ]
      } }
    ]).toArray()
    const stats: Record<string, number> = { total: 0 }
    for (const row of result.counts) { stats[row._id] = row.count; stats.total += row.count }
    const total = statuses.length ? statuses.reduce((sum, key) => sum + (stats[key] || 0), 0) : stats.total
    return { jobs, applications: result.applications, stats, pagination: { page, limit, total, total_pages: Math.ceil(total / limit) } }
  }

  async getMyAppliedJobs({
    candidateId,
    status,
    page,
    limit, keyword = '', days, salary
  }: {
    candidateId: ObjectId
    keyword?: string
    days?: number
    salary?: string
    status?: JobApplicationStatus
    page: number
    limit: number
  }) {
    const query: {
      candidate_id: ObjectId
      status?: JobApplicationStatus
    } = {
      candidate_id: candidateId
    }

    if (status) {
      query.status = status
    }

    const filters: Document[] = []
    if (keyword) {
      const pattern = new RegExp(escapeRegExp(keyword), 'i')
      filters.push({ $match: { $or: ['job.title', 'company.company_name', 'job.location', 'job.skills', 'job.level', 'job.job_type'].map(field => ({ [field]: pattern })) } })
    }
    if (days) filters.push({ $match: { applied_at: { $gte: new Date(Date.now() - days * 86400000) } } })
    if (salary === 'negotiable') filters.push({ $match: { $or: [{ 'job.salary.is_negotiable': true }, { 'job.salary.min': null, 'job.salary.max': null }] } })
    else if (salary) {
      const min = { $ifNull: ['$job.salary.min', 0] }
      const max = { $ifNull: ['$job.salary.max', min] }
      const condition = salary === 'under-20' ? { $and: [{ $gt: [max, 0] }, { $lt: [max, 20000000] }] }
        : salary === 'above-40' ? { $gt: [min, 40000000] } : { $and: [{ $lte: [min, 40000000] }, { $gte: [max, 20000000] }] }
      filters.push({ $match: { 'job.salary.currency': 'VND', 'job.salary.is_negotiable': { $ne: true }, $expr: condition } })
    }
    const [result] = await databaseService.jobApplications.aggregate([
          {
            $match: query
          },
          {
            $lookup: {
              from: databaseService.jobs.collectionName,
              localField: 'job_id',
              foreignField: '_id',
              as: 'job'
            }
          },
          {
            $unwind: '$job'
          },
          {
            $lookup: {
              from: databaseService.companies.collectionName,
              localField: 'company_id',
              foreignField: '_id',
              as: 'company'
            }
          },
          {
            $unwind: '$company'
          },
          ...filters,
          { $facet: { count: [{ $count: 'total' }], applications: [{
            $sort: {
              applied_at: -1, _id: -1
            }
          },
          {
            $skip: (page - 1) * limit
          },
          {
            $limit: limit
          },
          {
            $project: {
              _id: 1,
              status: 1,
              applied_at: 1,
              updated_at: 1,
              'resume_snapshot.cv_url': 1,
              job: {
                _id: '$job._id',
                title: '$job.title',
                level: '$job.level',
                job_type: '$job.job_type',
                description: '$job.description',
                location: '$job.location',
                salary: '$job.salary',
                expired_at: '$job.expired_at',
                status: '$job.status'
              },
              company: {
                _id: '$company._id',
                company_name: '$company.company_name',
                logo: '$company.logo'
              }
            }
          }] } }
        ]).toArray()
    const counts = await databaseService.jobApplications.aggregate([
      { $match: { candidate_id: candidateId } }, { $group: { _id: '$status', n: { $sum: 1 } } }
    ]).toArray()
    const stats = { total: 0, accepted: 0, interviews: 0, pending: 0 }
    for (const row of counts) {
      stats.total += row.n
      if (row._id === 'hired') stats.accepted += row.n
      if (row._id === 'interviewing') stats.interviews += row.n
      if (['submitted', 'reviewing', 'shortlisted'].includes(row._id)) stats.pending += row.n
    }
    const total = result.count[0]?.total || 0

    return {
      applications: result.applications as AppliedJobListItem[], stats,
      pagination: {
        page,
        limit,
        total,
        total_pages: Math.ceil(total / limit)
      }
    }
  }

  async withdrawMyJobApplication(applicationId: ObjectId) {
    return databaseService.jobApplications.findOneAndUpdate(
      { _id: applicationId },
      {
        $set: {
          status: JobApplicationStatus.WITHDRAWN,
          updated_at: new Date()
        }
      },
      {
        returnDocument: 'after'
      }
    )
  }
}

const jobApplicationService = new JobApplicationService()
export default jobApplicationService

