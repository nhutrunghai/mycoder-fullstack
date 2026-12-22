import databaseService from '~/configs/database.config'
import { ObjectId } from 'mongodb'
import Company, { CompanyDetails } from '~/models/schema/client/companies.schema'

export type PublicCompanyDetail = {
  _id: ObjectId
  company_name: string
  logo?: string
  website?: string
  address: string
  description?: string
  verified?: boolean
}

class CompanyService {
  async getOverview(companyId: ObjectId) {
    const now = new Date()
    const cutoff = new Date(now.getTime() - 30 * 86400000)
    const open = { company_id: companyId, status: 'open' as const, moderation_status: 'active' as const, expired_at: { $gt: now }, published_at: { $ne: null } }
    const [jobs, totalJobs, openJobs, [applications]] = await Promise.all([
      databaseService.jobs.aggregate([
        { $match: open }, { $sort: { published_at: -1, _id: -1 } }, { $limit: 3 },
        { $lookup: { from: databaseService.jobApplications.collectionName, localField: '_id', foreignField: 'job_id', as: 'counts',
          pipeline: [{ $match: { company_id: companyId } }, { $group: { _id: null, total: { $sum: 1 }, interviewing: { $sum: { $cond: [{ $eq: ['$status', 'interviewing'] }, 1, 0] } } } }] } },
        { $project: { title: 1, location: 1, job_type: 1, total: { $ifNull: [{ $first: '$counts.total' }, 0] }, interviewing: { $ifNull: [{ $first: '$counts.interviewing' }, 0] } } }
      ]).toArray(),
      databaseService.jobs.countDocuments({ company_id: companyId }),
      databaseService.jobs.aggregate([{ $match: open }, { $count: 'value' }]).toArray(),
      databaseService.jobApplications.aggregate([
        { $match: { company_id: companyId } },
        { $facet: {
          stats: [{ $group: { _id: null, totalApplications: { $sum: 1 },
            newApplications: { $sum: { $cond: [{ $and: [{ $eq: ['$status', 'submitted'] }, { $gte: ['$applied_at', cutoff] }] }, 1, 0] } },
            interviewing: { $sum: { $cond: [{ $eq: ['$status', 'interviewing'] }, 1, 0] } } } }],
          recent: [{ $sort: { updated_at: -1, applied_at: -1, _id: -1 } }, { $limit: 5 },
            { $lookup: { from: databaseService.jobs.collectionName, localField: 'job_id', foreignField: '_id', as: 'job', pipeline: [{ $match: { company_id: companyId } }, { $project: { title: 1 } }] } },
            { $project: { status: 1, applied_at: 1, updated_at: 1, 'resume_snapshot.full_name': 1, job: { $first: '$job' } } }]
        } }
      ]).toArray()
    ])
    const counts = applications?.stats[0]
    return { jobs, recent: applications?.recent ?? [], stats: { totalJobs, openJobs: openJobs[0]?.value ?? 0,
      totalApplications: counts?.totalApplications ?? 0, newApplications: counts?.newApplications ?? 0, interviewing: counts?.interviewing ?? 0 } }
  }

  async createCompany(data: Company) {
    return databaseService.companies.insertOne(data)
  }

  async updateCompany(company: Company, data: Partial<Pick<Company, 'company_name' | 'logo' | 'website' | 'address' | 'description'>> & CompanyDetails) {
    return databaseService.companies.findOneAndUpdate(
      { _id: company._id, user_id: company.user_id },
      {
        $set: {
          ...data,
          updated_at: new Date()
        },
        ...(data.logo !== undefined && data.logo !== company.logo ? { $unset: { logo_file_key: '' } } : {})
      },
      { returnDocument: 'after' }
    )
  }

  async getPublicCompanyDetail(companyId: string): Promise<PublicCompanyDetail | null> {
    if (!ObjectId.isValid(companyId)) {
      return null
    }

    return databaseService.companies.findOne(
      { _id: new ObjectId(companyId) },
      {
        projection: {
          _id: 1,
          company_name: 1,
          logo: 1,
          website: 1,
          address: 1,
          description: 1,
          verified: 1
        }
      }
    )
  }
}

const companyService = new CompanyService()
export default companyService

