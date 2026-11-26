import { ObjectId } from 'mongodb'
import { JobLevel, JobType } from '~/constants/enums'

export type HomeJobFilters = {
  location?: string
  job_type?: JobType
  level?: JobLevel
  category_id?: string
  salary_band?: 'under-15' | '15-to-25' | '25-plus' | 'negotiable'
}

export function buildHomeJobFilter(filters: HomeJobFilters, prefix = ''): Record<string, unknown> {
  const match: Record<string, unknown> = {}
  if (filters.location) match[`${prefix}location`] = filters.location
  if (filters.job_type) match[`${prefix}job_type`] = filters.job_type
  if (filters.level) match[`${prefix}level`] = filters.level
  if (filters.category_id) match[`${prefix}category_ids`] = new ObjectId(filters.category_id)

  if (filters.salary_band === 'negotiable') {
    match[`${prefix}salary.is_negotiable`] = true
    match[`${prefix}salary.min`] = null
    match[`${prefix}salary.max`] = null
  } else if (filters.salary_band) {
    // Non-overlapping VND bands use the advertised upper bound, or the lower
    // bound for open-ended offers. Unknown salaries must not count as zero.
    const amount = { $ifNull: [`$${prefix}salary.max`, `$${prefix}salary.min`] }
    const [min, max] = {
      'under-15': [0, 15_000_000],
      '15-to-25': [15_000_000, 25_000_000],
      '25-plus': [25_000_000, null]
    }[filters.salary_band]
    match[`${prefix}salary.currency`] = 'VND'
    match.$expr = {
      $and: [
        { $isNumber: amount },
        { $gte: [amount, min] },
        ...(max === null ? [] : [{ $lt: [amount, max] }])
      ]
    }
  }
  return match
}
