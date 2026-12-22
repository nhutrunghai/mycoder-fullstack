import { ObjectId } from 'mongodb'
import _ from 'lodash'
import databaseService from '~/configs/database.config'
import { JobModerationStatus, JobPromotionStatus, JobPromotionType, JobStatus } from '~/constants/enums'

class PublicCompanyService {
  async getShowcase() {
    const now = new Date()
    const publicJobs = {
      status: JobStatus.OPEN,
      moderation_status: JobModerationStatus.ACTIVE,
      published_at: { $lte: now },
      expired_at: { $gt: now }
    }
    return databaseService.jobs.aggregate([
      { $match: publicJobs },
      // Include every open-job category so the homepage filters cover the full company listing.
      {
        $group: {
          _id: '$company_id',
          total_jobs: { $sum: 1 },
          category_ids: { $addToSet: '$category_ids' }
        }
      },
      {
        $lookup: {
          from: databaseService.companies.collectionName,
          localField: '_id',
          foreignField: '_id',
          pipeline: [
            { $match: { verified: true } },
            { $project: { company_name: 1, logo: 1, address: 1, verified: 1 } }
          ],
          as: 'company'
        }
      },
      { $unwind: '$company' },
      { $sort: { total_jobs: -1, _id: 1 } },
      {
        $lookup: {
          from: databaseService.jobs.collectionName,
          localField: '_id',
          foreignField: 'company_id',
          pipeline: [
            { $match: publicJobs },
            { $sort: { published_at: -1, _id: -1 } },
            { $limit: 4 },
            { $project: { title: 1, location: 1, salary: 1, level: 1, job_type: 1, skills: 1, published_at: 1, expired_at: 1 } }
          ],
          as: 'jobs'
        }
      },
      { $project: { _id: 0, company: 1, total_jobs: 1, category_ids: 1, jobs: 1 } }
    ]).toArray()
  }

  async getProfile(
    companyId: string,
    page: number,
    limit: number,
    filters: { q?: string; location?: string; categoryId?: string } = {}
  ) {
    if (!/^[a-fA-F0-9]{24}$/.test(companyId)) return null

    const company = await databaseService.companies.findOne(
      { _id: new ObjectId(companyId) },
      { projection: { company_name: 1, logo: 1, website: 1, address: 1, description: 1, verified: 1,
        industry: 1, company_size: 1, founded_year: 1, offices: 1, 'cover.url': 1, 'gallery.url': 1 } }
    )
    if (!company || company.verified !== true) return null

    const now = new Date()
    const baseMatch = {
      company_id: new ObjectId(companyId),
      status: JobStatus.OPEN,
      moderation_status: JobModerationStatus.ACTIVE,
      published_at: { $lte: now },
      expired_at: { $gt: now }
    }
    const keyword = filters.q?.trim()
    const location = filters.location?.trim()
    const categoryId = filters.categoryId?.trim()
    const match = {
      ...baseMatch,
      ...(keyword ? {
        $or: [
          { title: { $regex: _.escapeRegExp(keyword), $options: 'i' } },
          { skills: { $regex: _.escapeRegExp(keyword), $options: 'i' } }
        ]
      } : {}),
      ...(location ? { location: { $regex: _.escapeRegExp(location), $options: 'i' } } : {}),
      ...(categoryId ? { category_ids: new ObjectId(categoryId) } : {})
    }
    const [jobs, total, allJobsTotal, locations, rawCategoryIds] = await Promise.all([
      databaseService.jobs
        .find(match, {
          projection: {
            _id: 1,
            title: 1,
            location: 1,
            job_type: 1,
            level: 1,
            salary: 1,
            skills: 1,
            category_ids: 1,
            published_at: 1,
            expired_at: 1
          }
        })
        .sort({ published_at: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .toArray(),
      databaseService.jobs.countDocuments(match),
      keyword || location || categoryId ? databaseService.jobs.countDocuments(baseMatch) : Promise.resolve(null),
      databaseService.jobs.distinct('location', baseMatch),
      databaseService.jobs.distinct('category_ids', baseMatch)
    ])

    const categoryIds = [...new Set(rawCategoryIds
      .filter((value) => ObjectId.isValid(String(value)))
      .map((value) => String(value)))]
      .map((value) => new ObjectId(value))
    const categories = categoryIds.length
      ? await databaseService.jobCategories
        .find({ _id: { $in: categoryIds }, is_active: { $ne: false } }, { projection: { name: 1, slug: 1 } })
        .sort({ sort_order: 1, name: 1 })
        .toArray()
      : []

    // Only fetch promotion metadata for visible jobs; never change promotion or job records on a profile read.
    const promotions = jobs.length ? await databaseService.jobPromotions.find({
      company_id: new ObjectId(companyId),
      job_id: { $in: jobs.map((job) => job._id) },
      type: JobPromotionType.HOMEPAGE_FEATURED,
      status: { $in: [JobPromotionStatus.ACTIVE, JobPromotionStatus.SCHEDULED] },
      starts_at: { $lte: now },
      ends_at: { $gt: now }
    }, { projection: { job_id: 1 } }).toArray() : []
    const promotedIds = new Set(promotions.map((promotion) => promotion.job_id.toString()))

    return {
      company,
      jobs: jobs.map((job) => ({ ...job, promotion: { is_active: promotedIds.has(job._id.toString()) } })),
      total_jobs: allJobsTotal ?? total,
      categories: categories.map((category) => ({
        id: category._id?.toString(),
        name: category.name,
        slug: category.slug
      })),
      locations: locations.filter((item): item is string => typeof item === 'string' && Boolean(item.trim()))
        .sort((a, b) => a.localeCompare(b, 'vi')),
      pagination: { page, limit, total, total_pages: Math.ceil(total / limit) }
    }
  }
}

export default new PublicCompanyService()
