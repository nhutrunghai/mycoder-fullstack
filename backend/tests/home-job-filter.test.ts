import { ObjectId } from 'mongodb'
import { JobLevel, JobType } from '../src/constants/enums'
import { buildHomeJobFilter } from '../src/services/client/home-job-filter'
import { getFeaturedPublicJobsValidator, getLatestPublicJobsValidator } from '../src/validators/client/job.validator'

describe('homepage job feeds', () => {
  const category = new ObjectId()

  it('matches location, work mode, experience and the category before pagination', () => {
    expect(buildHomeJobFilter({
      location: 'Ha Noi',
      job_type: JobType.REMOTE,
      level: JobLevel.SENIOR,
      category_id: category.toString()
    })).toEqual({
      location: 'Ha Noi',
      job_type: 'remote',
      level: 'senior',
      category_ids: category
    })
  })

  it('matches negotiable salaries without disclosed amounts on the featured feed', () => {
    expect(buildHomeJobFilter({ salary_band: 'negotiable' }, 'job.')).toEqual({
      'job.salary.is_negotiable': true,
      'job.salary.min': null,
      'job.salary.max': null
    })
  })

  it('keeps adjacent salary bands disjoint and excludes missing amounts', () => {
    const amount = { $ifNull: ['$salary.max', '$salary.min'] }
    expect(buildHomeJobFilter({ salary_band: '15-to-25' })).toEqual({
      'salary.currency': 'VND',
      $expr: {
        $and: [{ $isNumber: amount }, { $gte: [amount, 15_000_000] }, { $lt: [amount, 25_000_000] }]
      }
    })
  })

  it('validates the filter and paid-only API values', () => {
    expect(getLatestPublicJobsValidator.safeParse({ query: { salary_band: 'unknown' } }).success).toBe(false)
    expect(getLatestPublicJobsValidator.safeParse({ query: { category_id: 'broken' } }).success).toBe(false)
    expect(getFeaturedPublicJobsValidator.safeParse({ query: { paid_only: '1' } }).success).toBe(false)
    expect(getFeaturedPublicJobsValidator.parse({ query: { paid_only: 'true' } }).query.paid_only).toBe('true')
  })
})
