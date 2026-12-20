import { refreshAccessToken } from '../api/tokenRefresh.js'
import { genUploader } from 'uploadthing/client'
import { repairText } from '../utils/textRepair.js'
import { profileText } from '../utils/profileText.js'
import { buildApiUrl, clearClientAuthSession, createJsonHeaders, getAccessToken, getApiOrigin } from '../config/api'

const FAVORITE_CACHE_TTL = 30000
const JSON_GET_CACHE_TTL = 10000
const EMPLOYER_OVERVIEW_CACHE_TTL = 15000
const EMPLOYER_OVERVIEW_JOB_LIMIT = 24
const EMPLOYER_RECENT_JOB_LIMIT = 8
const EMPLOYER_RECENT_APPLICATION_LIMIT = 5
let favoriteIdsCache = null
let employerOverviewCache = null
const jsonGetCache = new Map()
const jsonGetInflight = new Map()
const { uploadFiles } = genUploader({
  url: `${getApiOrigin()}/api/uploadthing`,
})

function getRequestMethod(options = {}) {
  return String(options.method || 'GET').toUpperCase()
}

function getJsonCacheKey(path, options = {}) {
  return `${options.auth ? getAccessToken() || 'auth' : 'public'}:${path}`
}

function clearJsonCacheByPath(pathPrefix) {
  for (const key of jsonGetCache.keys()) {
    const [, path = ''] = key.split(':', 2)
    if (path.startsWith(pathPrefix)) {
      jsonGetCache.delete(key)
    }
  }
}

async function runJsonRequest(path, options, headers) {
  return fetch(buildApiUrl(path), {
    ...options,
    credentials: 'include',
    headers,
  })
}

async function requestJson(path, options = {}) {
  const method = getRequestMethod(options)
  const cacheable = method === 'GET' && !options.noCache
  const cacheKey = cacheable ? getJsonCacheKey(path, options) : ''

  if (cacheable) {
    const cached = jsonGetCache.get(cacheKey)
    if (cached && Date.now() - cached.time < JSON_GET_CACHE_TTL) {
      return cached.payload
    }

    const inflight = jsonGetInflight.get(cacheKey)
    if (inflight) return inflight
  }

  const run = async () => {
  const headers = createJsonHeaders(options.headers, {
    auth: Boolean(options.auth),
    hasBody: Boolean(options.body),
  })

  let res = await runJsonRequest(path, options, headers)

  if (res.status === 401 && options.auth) {
    try {
      await refreshAccessToken()
      const retryHeaders = createJsonHeaders(options.headers, {
        auth: true,
        hasBody: Boolean(options.body),
      })
      res = await runJsonRequest(path, options, retryHeaders)
    } catch (error) {
      clearClientAuthSession()
      if (options.redirectOnUnauthorized !== false && typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`)
      }
      throw error
    }
  }

  const contentType = res.headers.get('Content-Type') || ''
  const isJsonResponse = contentType.includes('application/json')
  const payload = isJsonResponse ? await res.json().catch(() => null) : null

  if (!res.ok) {
    const validationMessage = Array.isArray(payload?.error)
      ? payload.error
          .map((item) => item?.message)
          .filter(Boolean)
          .join('. ')
      : ''
    const error = new Error(validationMessage || payload?.message || 'Khong the tai du lieu luc nay. Vui long thu lai sau.')
    error.status = res.status
    error.payload = payload
    throw error
  }

    if (!isJsonResponse) {
      throw new Error('Khong the tai du lieu luc nay. Vui long thu lai sau.')
    }

    if (cacheable) {
      jsonGetCache.set(cacheKey, {
        time: Date.now(),
        payload,
      })
    }

    return payload
  }

  const promise = run()

  if (cacheable) {
    jsonGetInflight.set(cacheKey, promise)
    promise.then(
      () => jsonGetInflight.delete(cacheKey),
      () => jsonGetInflight.delete(cacheKey),
    )
  }

  return promise
}

function formatSalary(salary) {
  if (!salary || typeof salary !== 'object') return 'Th\u1ecfa thu\u1eadn'
  if (salary.is_negotiable && salary.min == null && salary.max == null) return 'Th\u1ecfa thu\u1eadn'

  const unit = salary.currency === 'USD' ? 'USD' : 'VN\u0110'
  const formatAmount = (value) => {
    if (typeof value !== 'number') return null
    if (salary.currency === 'USD') return value.toLocaleString('en-US')
    return `${Math.round(value / 1000000)}M`
  }

  const min = formatAmount(salary.min)
  const max = formatAmount(salary.max)

  if (min && max) return `${min} - ${max} ${unit}`
  if (min) return `T\u1eeb ${min} ${unit}`
  if (max) return `\u0110\u1ebfn ${max} ${unit}`
  return 'Th\u1ecfa thu\u1eadn'
}

function normalizeObjectId(value) {
  if (!value) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'object') {
    if (typeof value.$oid === 'string') return value.$oid
    if (typeof value.toString === 'function') {
      const stringValue = value.toString()
      if (stringValue && stringValue !== '[object Object]') return stringValue
    }
  }
  return ''
}

function isMongoObjectId(value) {
  return /^[a-fA-F0-9]{24}$/.test(String(value || '').trim())
}

function formatDate(value) {
  if (!value) return '\u0110ang c\u1eadp nh\u1eadt'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '\u0110ang c\u1eadp nh\u1eadt'
  return date.toLocaleDateString('vi-VN')
}

function formatEmployerRelativeTime(value) {
  if (!value) return 'M\u1edbi \u0111\u0103ng'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'M\u1edbi \u0111\u0103ng'
  const diffDays = Math.max(0, Math.floor((Date.now() - date.getTime()) / 86400000))
  if (diffDays === 0) return 'H\u00f4m nay'
  if (diffDays === 1) return '1 ng\u00e0y tr\u01b0\u1edbc'
  return `${diffDays} ng\u00e0y tr\u01b0\u1edbc`
}

function splitTextList(value) {
  if (Array.isArray(value)) return value
  if (!value) return []
  return String(value)
    .split('\n')
    .map((item) => item.replace(/^\s*-\s*/, '').trim())
    .filter(Boolean)
}

function mapApplicationStatus(status) {
  switch (status) {
    case 'submitted': return 'Ch\u1edd duy\u1ec7t'
    case 'reviewing':
    case 'interviewing': return '\u0110ang xem x\u00e9t'
    case 'shortlisted':
    case 'hired': return 'Ch\u1ea5p nh\u1eadn'
    case 'rejected': return 'T\u1eeb ch\u1ed1i'
    case 'withdrawn': return '\u0110\u00e3 r\u00fat'
    default: return '\u0110ang xem x\u00e9t'
  }
}

function mapJobLifecycleStatus(status) {
  switch (status) {
    case 'open': return '\u0110ang m\u1edf'
    case 'paused': return 'T\u1ea1m d\u1eebng'
    case 'closed': return '\u0110\u00e3 \u0111\u00f3ng'
    case 'expired': return 'H\u1ebft h\u1ea1n'
    case 'draft': return 'B\u1ea3n nh\u00e1p'
    default: return '\u0110ang m\u1edf'
  }
}

function mapJobType(value) {
  switch (value) {
    case 'full-time':
    case 'full_time': return 'To\u00e0n th\u1eddi gian'
    case 'part-time':
    case 'part_time': return 'B\u00e1n th\u1eddi gian'
    case 'internship': return 'Th\u1ef1c t\u1eadp'
    case 'contract': return 'H\u1ee3p \u0111\u1ed3ng'
    case 'remote': return 'Remote'
    case 'hybrid': return 'Hybrid'
    default: return value || '\u0110ang c\u1eadp nh\u1eadt'
  }
}

function mapLevel(value) {
  switch (value) {
    case 'intern': return 'Intern'
    case 'fresher': return 'Fresher'
    case 'junior': return 'Junior'
    case 'middle': return 'Middle'
    case 'senior': return 'Senior'
    case 'lead': return 'Lead'
    default: return value || '\u0110ang c\u1eadp nh\u1eadt'
  }
}


function getJobCategoryNames(job = {}) {
  if (Array.isArray(job.category_names) && job.category_names.length) return job.category_names
  if (Array.isArray(job.categories) && job.categories.length) {
    return job.categories.map((item) => (typeof item === 'string' ? item : item?.name || item?.slug)).filter(Boolean)
  }
  if (Array.isArray(job.category) && job.category.length) return job.category
  return []
}

function normalizePublicJob(job) {
  const company = job.company || {}
  const applicationStatus = job.my_application?.status || job.application_status || job.applied_status
  const requirements = splitTextList(job.requirements).map(repairText)
  const responsibilities = splitTextList(job.description).map(repairText)
  const benefits = splitTextList(job.benefits).map(repairText)
  const backendId = normalizeObjectId(job._id || job.id)

  return {
    id: backendId || job.id,
    backendId,
    applyId: backendId,
    title: repairText(job.title),
    companyId: normalizeObjectId(company._id || job.company_id),
    isSponsored: job.promotion?.is_sponsored === true || job.promotion?.is_active === true,
    company: repairText(company.company_name || job.company_name || job.company || '\u0110ang c\u1eadp nh\u1eadt'),
    avatar: company.logo || job.logo || job.avatar || 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?w=96&h=96&fit=crop',
    salary: formatSalary(job.salary),
    salaryMin: typeof job.salary?.min === 'number' ? job.salary.min : null,
    salaryMax: typeof job.salary?.max === 'number' ? job.salary.max : null,
    salaryCurrency: job.salary?.currency || 'VND',
    location: repairText(job.location || company.address || '\u0110ang c\u1eadp nh\u1eadt'),
    status: applicationStatus ? mapApplicationStatus(applicationStatus) : mapJobLifecycleStatus(job.status),
    postedAt: formatRelativeTime(job.published_at),
    publishedAt: job.published_at,
    appliedAt: job.my_application?.applied_at || job.applied_at || '',
    updatedAt: job.my_application?.updated_at || job.updated_at || '',
    categoryIds: Array.isArray(job.category_ids) ? job.category_ids.map(String) : [],
    skills: Array.isArray(job.skills) ? job.skills.map(repairText) : [],
    requirements: requirements[0] || responsibilities[0] || '\u0110ang c\u1eadp nh\u1eadt y\u00eau c\u1ea7u',
    deadline: formatDate(job.expired_at),
    experience: mapLevel(job.level),
    level: mapLevel(job.level),
    openings: typeof job.quantity === 'number' ? `${String(job.quantity).padStart(2, '0')} ng\u01b0\u1eddi` : '\u0110ang c\u1eadp nh\u1eadt',
    workMode: mapJobType(job.job_type),
    summary: responsibilities[0] || repairText(company.description) || '\u0110ang c\u1eadp nh\u1eadt',
    tags: [...new Set([...(job.skills || []), ...getJobCategoryNames(job), job.job_type, job.level].filter(Boolean).map(repairText))],
    responsibilities,
    requirementsList: requirements,
    benefits,
    richDescription: job.description || '',
    richRequirements: job.requirements || '',
    richBenefits: job.benefits || '',
    companyDescription: repairText(company.description || '\u0110ang c\u1eadp nh\u1eadt'),
    companyFacts: {
      size: repairText(company.size || company.company_size || ''),
      website: company.website || '',
      address: repairText(company.address || ''),
      verified: company.verified || false,
    },
  }
}

function normalizeJobDetail(job, company, myApplication) {
  const requirements = splitTextList(job.requirements).map(repairText)
  const responsibilities = splitTextList(job.description).map(repairText)
  const benefits = splitTextList(job.benefits).map(repairText)
  const backendId = normalizeObjectId(job._id || job.id)

  return {
    id: backendId || job.id,
    backendId,
    applyId: backendId,
    title: repairText(job.title),
    companyId: normalizeObjectId(company?._id || job.company_id),
    company: repairText(company?.company_name || '\u0110ang c\u1eadp nh\u1eadt'),
    avatar: company?.logo || job.logo || '',
    salary: formatSalary(job.salary),
    salaryMin: typeof job.salary?.min === 'number' ? job.salary.min : null,
    salaryMax: typeof job.salary?.max === 'number' ? job.salary.max : null,
    salaryCurrency: job.salary?.currency || 'VND',
    deadline: formatDate(job.expired_at),
    location: repairText(job.location || company?.address || '\u0110ang c\u1eadp nh\u1eadt'),
    experience: mapLevel(job.level),
    level: mapLevel(job.level),
    openings: typeof job.quantity === 'number' ? `${String(job.quantity).padStart(2, '0')} ng\u01b0\u1eddi` : '\u0110ang c\u1eadp nh\u1eadt',
    workMode: mapJobType(job.job_type),
    status: myApplication?.status ? mapApplicationStatus(myApplication.status) : mapJobLifecycleStatus(job.status),
    postedAt: formatRelativeTime(job.published_at),
    summary: responsibilities[0] || repairText(company?.description) || '\u0110ang c\u1eadp nh\u1eadt',
    tags: [...new Set([...(job.skills || []), ...getJobCategoryNames(job)].map(repairText))],
    categoryIds: Array.isArray(job.category_ids) ? job.category_ids.map(String) : [],
    responsibilities,
    requirements,
    benefits,
    richDescription: job.description || '',
    richRequirements: job.requirements || '',
    richBenefits: job.benefits || '',
    companyDescription: repairText(company?.description || '\u0110ang c\u1eadp nh\u1eadt'),
    companyFacts: {
      size: repairText(company?.size || company?.company_size || ''),
      website: company?.website || '',
      address: repairText(company?.address || ''),
      verified: company?.verified || false,
    },
    companyInfo: company || {},
    myApplication: myApplication || null,
  }
}

function getAppliedItems(payloadData) {
  if (Array.isArray(payloadData?.applications)) return payloadData.applications
  if (Array.isArray(payloadData?.jobs)) return payloadData.jobs
  if (Array.isArray(payloadData?.items)) return payloadData.items
  if (Array.isArray(payloadData)) return payloadData
  return []
}

function getApplicationStatus(item) {
  return item.status || item.my_application?.status || item.application?.status || ''
}

function getApplicationUpdatedAt(item) {
  return item.updated_at || item.my_application?.updated_at || item.application?.updated_at || item.applied_at || item.my_application?.applied_at || item.application?.applied_at || ''
}

function getApplicationTitle(item) {
  const jobTitle = repairText(item.job?.title || item.title || 'c\u00f4ng vi\u1ec7c')
  const companyName = repairText(item.company?.company_name || item.job?.company?.company_name || item.company_name || '')
  return companyName ? `${jobTitle} t\u1ea1i ${companyName}` : jobTitle
}

function mapApplicationActivity(item) {
  const target = getApplicationTitle(item)
  const status = getApplicationStatus(item)
  const updatedAt = getApplicationUpdatedAt(item)

  switch (status) {
    case 'reviewing': return { title: `Nh\u00e0 tuy\u1ec3n d\u1ee5ng \u0111ang xem x\u00e9t h\u1ed3 s\u01a1 cho v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-blue-600' }
    case 'shortlisted': return { title: `H\u1ed3 s\u01a1 c\u1ee7a b\u1ea1n \u0111\u00e3 v\u00e0o danh s\u00e1ch ph\u00f9 h\u1ee3p cho v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-emerald-600' }
    case 'interviewing': return { title: `B\u1ea1n \u0111\u00e3 \u0111\u01b0\u1ee3c m\u1eddi ph\u1ecfng v\u1ea5n cho v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-amber-600' }
    case 'hired': return { title: `B\u1ea1n \u0111\u00e3 \u0111\u01b0\u1ee3c nh\u1eadn cho v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-emerald-600' }
    case 'rejected': return { title: `H\u1ed3 s\u01a1 ch\u01b0a ph\u00f9 h\u1ee3p v\u1edbi v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-rose-600' }
    case 'withdrawn': return { title: `B\u1ea1n \u0111\u00e3 r\u00fat h\u1ed3 s\u01a1 kh\u1ecfi v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-slate-500' }
    case 'submitted':
    default: return { title: `\u0110\u00e3 \u1ee9ng tuy\u1ec3n v\u1ecb tr\u00ed ${target}`, time: formatRelativeTime(updatedAt), tone: 'text-violet-600' }
  }
}

function normalizeAppliedJobItem(item) {
  const baseJob = item.job || item
  const application = item.my_application || item.application || {
    _id: item._id,
    status: item.status,
    applied_at: item.applied_at,
    updated_at: item.updated_at,
    resume_snapshot: item.resume_snapshot,
  }
  const merged = {
    ...baseJob,
    company: item.company || baseJob.company,
    my_application: application,
    application_status: item.status || item.application_status || application?.status,
  }
  const normalized = normalizePublicJob(merged)
  const resumeUrl = application?.resume_snapshot?.cv_url || ''
  let resumeFileName = ''
  try {
    resumeFileName = decodeURIComponent(new URL(resumeUrl).pathname.split('/').pop() || '')
  } catch {
    resumeFileName = resumeUrl.split('/').pop()?.split('?')[0] || ''
  }

  return {
    ...normalized,
    applicationId: item._id || application?._id || '',
    rawStatus: item.status || application?.status || '',
    resumeFileName,
  }
}

async function normalizeAppliedJobItemWithDetail(item, { noCache = false } = {}) {
  const normalized = normalizeAppliedJobItem(item)
  const jobId = normalizeObjectId(normalized.backendId || normalized.id)
  if (!isMongoObjectId(jobId)) return normalized

  try {
    const payload = await requestJson(`/jobs/${encodeURIComponent(jobId)}`, { auth: true, noCache })
    const detailJob = payload?.data?.job
    const company = payload?.data?.company
    const application = item.my_application || item.application || {
      _id: item._id,
      status: item.status,
      applied_at: item.applied_at,
      updated_at: item.updated_at,
      resume_snapshot: item.resume_snapshot,
    }

    if (!detailJob) return normalized

    return {
      ...normalizeJobDetail(detailJob, company, application),
      applicationId: normalized.applicationId,
      rawStatus: normalized.rawStatus,
      status: normalized.status,
      appliedAt: normalized.appliedAt,
      updatedAt: normalized.updatedAt,
      salaryMin: normalized.salaryMin,
      salaryMax: normalized.salaryMax,
      salaryCurrency: normalized.salaryCurrency,
      resumeFileName: normalized.resumeFileName,
    }
  } catch {
    return normalized
  }
}

export async function loadHomeMeta() {
  try {
    const payload = await requestJson('/job-categories')
    const categories = Array.isArray(payload?.data?.categories) ? payload.data.categories : []

    return {
      categories: categories
        .filter((item) => item?.is_active !== false && item?.name)
        .sort((a, b) => Number(a?.sort_order || 0) - Number(b?.sort_order || 0))
        .map((item) => ({
          id: item._id || item.id || item.slug || item.name,
          parentId: normalizeObjectId(item.parent_id),
          name: item.name,
          slug: item.slug,
          count: item.job_count ?? item.jobs_count ?? item.count ?? null,
        })),
    }
  } catch {
    return { categories: [] }
  }
}

export async function loadEmployerCompanyGate({ force = false } = {}) {
  try {
    const payload = await requestJson('/company/me', { auth: true, noCache: force })
    const company = payload?.data || null

    return {
      needsCompanyProfile: false,
      needsAdminApproval: company?.verified !== true,
      company,
    }
  } catch (error) {
    if (error.status === 404) {
      return {
        needsCompanyProfile: true,
        needsAdminApproval: false,
        company: null,
      }
    }
    throw error
  }
}

export async function loadJobsForHome({ page = 1, limit = 8 } = {}) {
  const payload = await requestJson(`/jobs/latest?page=${page}&limit=${limit}`)
  return getPublicJobsFromPayload(payload)
}

function getPublicJobsFromPayload(payload) {
  const items = Array.isArray(payload?.data?.items)
    ? payload.data.items
    : Array.isArray(payload?.data?.jobs)
      ? payload.data.jobs
      : Array.isArray(payload?.data)
        ? payload.data
        : []

  return items.map((item) => normalizePublicJob(item))
}

function homeJobQueryParams({ page, limit, filters = {}, paidOnly }) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  for (const key of ['location', 'job_type', 'level', 'category_id', 'salary_band']) {
    if (filters[key]) params.set(key, filters[key])
  }
  if (paidOnly) params.set('paid_only', 'true')
  return params.toString()
}

export async function loadFeaturedJobs({ page = 1, limit = 8, filters, paidOnly = false } = {}) {
  const payload = await requestJson(`/jobs/featured?${homeJobQueryParams({ page, limit, filters, paidOnly })}`)
  return {
    jobs: getPublicJobsFromPayload(payload),
    pagination: payload?.data?.pagination || null,
  }
}

export async function loadLatestJobs({ page = 1, limit = 8, filters } = {}) {
  const payload = await requestJson(`/jobs/latest?${homeJobQueryParams({ page, limit, filters })}`)
  return {
    jobs: getPublicJobsFromPayload(payload),
    pagination: payload?.data?.pagination || null,
  }
}

export async function searchPublicJobs(queryOrParams) {
  const shouldReturnSearchResult = typeof queryOrParams === 'object' && queryOrParams !== null
  const params =
    shouldReturnSearchResult
      ? queryOrParams
      : { q: queryOrParams }
  const query = String(params.q || '').trim()

  const searchParams = new URLSearchParams({
    page: String(params.page || 1),
    limit: String(params.limit || 10),
  })

  if (query.length >= 2) searchParams.set('q', query)
  if (params.location) searchParams.set('location', params.location)
  if (params.job_type) searchParams.set('job_type', params.job_type)
  if (params.level) searchParams.set('level', params.level)
  if (params.category_id) searchParams.set('category_id', params.category_id)
  if (['under-15', '15-to-25', '25-plus', 'negotiable'].includes(params.salary_band)) {
    searchParams.set('salary_band', params.salary_band)
  }
  if ([1, 3, 7, 14, 30].includes(Number(params.posted_within_days))) {
    searchParams.set('posted_within_days', String(params.posted_within_days))
  }
  if (['title', 'company', 'both'].includes(params.search_in)) {
    searchParams.set('search_in', params.search_in)
  }
  if (['relevance', 'published_at', 'updated_at', 'salary_desc', 'urgent'].includes(params.sort_by)) {
    searchParams.set('sort_by', params.sort_by)
  }

  const payload = await requestJson(`/jobs/search?${searchParams.toString()}`)
  const items = Array.isArray(payload?.data?.items)
    ? payload.data.items
    : Array.isArray(payload?.data?.jobs)
      ? payload.data.jobs
      : Array.isArray(payload?.data)
        ? payload.data
        : []

  const jobs = items.map((item) => normalizePublicJob(item))
  return shouldReturnSearchResult
    ? {
        jobs,
        pagination: payload?.data?.pagination || null,
      }
    : jobs
}

export async function loadJobDetail(id) {
  const payload = await requestJson(`/jobs/${encodeURIComponent(id)}`, { auth: Boolean(getAccessToken()) })
  const job = payload?.data?.job || payload?.data
  if (!job) throw new Error('Không tìm thấy công việc.')
  return normalizeJobDetail(job, payload?.data?.company || job.company, payload?.data?.my_application)
}

export async function loadCompanyShowcase() {
  const payload = await requestJson('/companies/showcase')
  return (payload?.data || []).map(({ company, total_jobs, jobs }) => ({
    id: normalizeObjectId(company._id),
    name: repairText(company.company_name),
    logo: company.logo || '',
    address: repairText(company.address || ''),
    totalJobs: total_jobs,
    jobs: (jobs || []).map((job) => normalizePublicJob({ ...job, company })),
  }))
}

export async function loadPublicCompany(id, { page = 1, q = '', location = '', categoryId = '' } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: '8' })
  if (q) params.set('q', q)
  if (location) params.set('location', location)
  if (categoryId) params.set('category_id', categoryId)
  const payload = await requestJson(`/companies/${encodeURIComponent(id)}?${params}`)
  const data = payload?.data
  if (!data?.company) throw new Error('Không tìm thấy công ty.')
  return {
    company: {
      id: normalizeObjectId(data.company._id),
      name: profileText(repairText(data.company.company_name)),
      logo: data.company.logo || '',
      website: data.company.website || '',
      address: profileText(repairText(data.company.address || '')),
      description: profileText(repairText(data.company.description || '')),
      verified: data.company.verified === true,
    },
    jobs: (data.jobs || []).map((job) => ({
      ...normalizePublicJob({ ...job, company: data.company }),
      isPromoted: job.promotion?.is_active === true,
    })),
    totalJobs: data.total_jobs ?? data.pagination?.total ?? 0,
    locations: data.locations || [],
    categories: (data.categories || []).map((category) => ({
      id: String(category.id || category._id || ''),
      name: repairText(category.name || ''),
      slug: category.slug || '',
    })).filter((category) => category.id && category.name),
    filters: { q, location, categoryId },
    pagination: data.pagination,
  }
}

export async function loadOtherJobDetails(currentId) {
  const payload = await requestJson('/jobs/latest?page=1&limit=5')
  return getPublicJobsFromPayload(payload).filter((item) => String(item.id) !== String(currentId))
}

export async function loadAppliedJobs({ status, keyword, days, salary, page = 1, limit = 100, withPagination = false, noCache = false } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  if (status) params.set('status', status)
  if (keyword?.trim()) params.set('keyword', keyword.trim())
  if (days) params.set('days', days)
  if (salary) params.set('salary', salary)
  const payload = await requestJson(`/jobs/me/applied?${params.toString()}`, { auth: true, noCache })
  const items = getAppliedItems(payload?.data)
  const result = {
    jobs: await Promise.all(items.map((item) => normalizeAppliedJobItemWithDetail(item, { noCache }))),
    stats: payload?.data?.stats,
    pagination: payload?.data?.pagination || {
      page,
      limit,
      total: items.length,
      total_pages: 1,
    },
  }

  return withPagination ? result : result.jobs
}

export function buildAppliedJobStats(jobs = []) {
  const total = jobs.length
  const pending = jobs.filter((job) => ['submitted', 'reviewing', 'shortlisted', 'interviewing'].includes(job.rawStatus)).length
  const accepted = jobs.filter((job) => job.rawStatus === 'hired').length
  return {
    total,
    pending,
    accepted,
    successRate: total ? `${Math.round((accepted / total) * 100)}%` : '0%',
  }
}

export async function loadAppliedJobStats() {
  const jobs = await loadAppliedJobs({ page: 1, limit: 100 })
  return buildAppliedJobStats(jobs)
}

export async function withdrawAppliedJob(jobId, { redirectOnUnauthorized = true } = {}) {
  const normalizedJobId = normalizeObjectId(jobId).trim()
  if (!isMongoObjectId(normalizedJobId)) {
    throw new Error('Tin tuyen dung nay chua co ma backend hop le de rut ho so.')
  }

  const response = await requestJson(`/jobs/${normalizedJobId}/withdraw`, {
    method: 'PATCH',
    auth: true,
    redirectOnUnauthorized,
  })
  return response?.data
}

export async function applyToJob(
  jobId,
  { cvId, coverLetter, fullName, email, phone } = {},
  { redirectOnUnauthorized = true } = {},
) {
  const normalizedJobId = normalizeObjectId(jobId).trim()
  if (!isMongoObjectId(normalizedJobId)) {
    throw new Error('Tin tuyen dung nay chua co ma backend hop le de ung tuyen. Vui long mo tin tuyen dung tu ket qua tim kiem backend.')
  }

  const normalizedCvId = normalizeObjectId(cvId).trim()
  if (!normalizedCvId) {
    throw new Error('Vui long chon CV de ung tuyen.')
  }
  if (!isMongoObjectId(normalizedCvId)) {
    throw new Error('CV duoc chon khong co ma hop le. Vui long tai lai danh sach CV hoac upload CV moi.')
  }

  const response = await requestJson(`/jobs/${normalizedJobId}/apply`, {
    method: 'POST',
    auth: true,
    redirectOnUnauthorized,
    body: JSON.stringify({
      cv_id: normalizedCvId,
      cover_letter: String(coverLetter || '').trim() || undefined,
      full_name: String(fullName || '').trim() || undefined,
      email: String(email || '').trim() || undefined,
      phone: String(phone || '').trim() || undefined,
    }),
  })

  return response?.data
}

export async function sendChatMessage({ message, sessionId, resumeId } = {}) {
  const normalizedMessage = String(message || '').trim()
  if (normalizedMessage.length < 2) {
    throw new Error('Vui long nhap noi dung toi thieu 2 ky tu.')
  }

  const body = {
    message: normalizedMessage,
  }

  if (sessionId) {
    body.session_id = String(sessionId).trim()
  }

  const normalizedResumeId = normalizeObjectId(resumeId).trim()
  if (normalizedResumeId) {
    if (!isMongoObjectId(normalizedResumeId)) {
      throw new Error('CV duoc chon khong co ma hop le.')
    }
    body.resume_id = normalizedResumeId
  }

  const response = await requestJson('/chat/jobs', {
    method: 'POST',
    auth: Boolean(getAccessToken()),
    body: JSON.stringify(body),
  })

  return response?.data || {}
}

function normalizeChatSessionSummary(item = {}) {
  return {
    id: String(item.session_id || item.id || ''),
    sessionId: String(item.session_id || item.id || ''),
    title: String(item.title || 'Cuộc trò chuyện mới').trim() || 'Cuộc trò chuyện mới',
    lastMessage: String(item.last_message || ''),
    intent: item.last_intent || '',
    createdAt: item.created_at || '',
    updatedAt: item.updated_at || '',
  }
}

function normalizeChatTurns(turns = []) {
  if (!Array.isArray(turns) || !turns.length) {
    return []
  }

  return turns.map((turn, index) => ({
    id: createLocalTurnId(`session_${index}`),
    role: turn?.role === 'user' ? 'user' : 'assistant',
    content: String(turn?.content || ''),
    createdAt: turn?.created_at || new Date().toISOString(),
    sources: Array.isArray(turn?.sources) ? turn.sources : [],
  }))
}

function createLocalTurnId(prefix = 'chat_turn') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

export async function loadChatSessions() {
  const payload = await requestJson('/chat/sessions', { auth: true, noCache: true })
  const items = Array.isArray(payload?.data?.sessions) ? payload.data.sessions : []
  return items.map((item) => normalizeChatSessionSummary(item))
}

export async function loadChatSessionDetail(sessionId) {
  const normalizedSessionId = normalizeObjectId(sessionId).trim()
  if (!isMongoObjectId(normalizedSessionId)) {
    throw new Error('Session chat khong hop le.')
  }

  const payload = await requestJson(`/chat/sessions/${encodeURIComponent(normalizedSessionId)}`, {
    auth: true,
    noCache: true,
  })
  const data = payload?.data || {}

  return {
    ...normalizeChatSessionSummary(data),
    messages: normalizeChatTurns(data.turns),
  }
}

export async function deleteChatSession(sessionId) {
  const normalizedSessionId = normalizeObjectId(sessionId).trim()
  if (!isMongoObjectId(normalizedSessionId)) {
    throw new Error('Session chat khong hop le.')
  }

  await requestJson(`/chat/sessions/${encodeURIComponent(normalizedSessionId)}`, {
    method: 'DELETE',
    auth: true,
  })

  return true
}

export async function loadCandidateDashboardSnapshot() {
  const payload = await requestJson('/jobs/me/applied?page=1&limit=100', { auth: true })
  const items = getAppliedItems(payload?.data)
  const sortedItems = items
    .slice()
    .sort((a, b) => new Date(getApplicationUpdatedAt(b)).getTime() - new Date(getApplicationUpdatedAt(a)).getTime())

  return {
    summary: {
      totalApplied: Number(payload?.data?.pagination?.total || items.length),
      hired: items.filter((item) => getApplicationStatus(item) === 'hired').length,
      pending: items.filter((item) =>
        ['submitted', 'reviewing', 'shortlisted', 'interviewing'].includes(getApplicationStatus(item))
      ).length,
      pipeline: {
        submitted: items.filter((item) => getApplicationStatus(item) === 'submitted').length,
        reviewing: items.filter((item) => ['reviewing', 'shortlisted'].includes(getApplicationStatus(item))).length,
        interviewing: items.filter((item) => getApplicationStatus(item) === 'interviewing').length,
        hired: items.filter((item) => getApplicationStatus(item) === 'hired').length,
      },
    },
    recentActivities: sortedItems.slice(0, 5).map((item) => mapApplicationActivity(item)),
    recentApplications: sortedItems.slice(0, 10).map(normalizeAppliedJobItem),
  }
}

function formatRelativeTime(value) {
  if (!value) return 'V\u1eeba c\u1eadp nh\u1eadt'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'V\u1eeba c\u1eadp nh\u1eadt'

  const diffMs = Date.now() - date.getTime()
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000))
  if (diffMinutes < 1) return 'V\u1eeba xong'
  if (diffMinutes < 60) return `${diffMinutes} ph\u00fat tr\u01b0\u1edbc`

  const diffHours = Math.floor(diffMinutes / 60)
  if (diffHours < 24) return `${diffHours} gi\u1edd tr\u01b0\u1edbc`

  const diffDays = Math.floor(diffHours / 24)
  if (diffDays === 1) return 'H\u00f4m qua'
  if (diffDays < 7) return `${diffDays} ng\u00e0y tr\u01b0\u1edbc`

  return date.toLocaleDateString('vi-VN')
}

function getCompanyJobsFromPayload(payload) {
  if (Array.isArray(payload?.data?.jobs)) return payload.data.jobs
  if (Array.isArray(payload?.data?.items)) return payload.data.items
  if (Array.isArray(payload?.jobs)) return payload.jobs
  return []
}

function getCompanyApplicationsFromPayload(payload) {
  if (Array.isArray(payload?.data?.applications)) return payload.data.applications
  if (Array.isArray(payload?.data?.items)) return payload.data.items
  if (Array.isArray(payload?.applications)) return payload.applications
  return []
}

function getEmployerApplicantInitials(name) {
  if (/^ứng\s+viên\b/i.test(String(name || '').trim())) return 'UV'
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  if (!parts.length) return 'UV'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0] || ''}${parts[parts.length - 1][0] || ''}`.toUpperCase()
}

function mapEmployerApplicationStatus(status) {
  switch (status) {
    case 'submitted': return 'M\u1edbi nh\u1eadn'
    case 'reviewing': return '\u0110ang xem'
    case 'shortlisted': return 'Ti\u1ec1m n\u0103ng'
    case 'interviewing': return 'Ph\u1ecfng v\u1ea5n'
    case 'hired': return '\u0110\u00e3 nh\u1eadn'
    case 'rejected': return 'T\u1eeb ch\u1ed1i'
    case 'withdrawn': return '\u0110\u00e3 r\u00fat'
    default: return 'Ch\u01b0a r\u00f5'
  }
}

function getEmployerApplicantTone(status) {
  switch (status) {
    case 'hired': return 'bg-emerald-100 text-emerald-700'
    case 'interviewing': return 'bg-amber-100 text-amber-700'
    case 'shortlisted': return 'bg-cyan-100 text-cyan-700'
    case 'rejected': return 'bg-rose-100 text-rose-700'
    case 'withdrawn': return 'bg-slate-200 text-slate-600'
    case 'reviewing': return 'bg-blue-100 text-blue-700'
    default: return 'bg-violet-100 text-violet-700'
  }
}

function normalizeEmployerApplicant(application = {}) {
  const name = repairText(application?.candidate?.full_name || application?.resume_snapshot?.full_name || '\u1ee8ng vi\u00ean m\u1edbi')
  const status = application?.status || 'submitted'

  return {
    id: normalizeObjectId(application?._id || application?.id),
    applicationId: normalizeObjectId(application?._id || application?.id),
    candidateId: normalizeObjectId(application?.candidate?._id || application?.candidate_id),
    name,
    email: application?.resume_snapshot?.email || '',
    phone: application?.resume_snapshot?.phone || '',
    cvUrl: application?.resume_snapshot?.cv_url || '',
    status,
    statusLabel: mapEmployerApplicationStatus(status),
    initials: getEmployerApplicantInitials(name),
    tone: getEmployerApplicantTone(status),
    appliedAt: application?.applied_at || '',
    updatedAt: application?.updated_at || '',
    avatar: application?.candidate?.avatar || '',
  }
}

function mapEmployerJobStatus(status) {
  switch (status) {
    case 'open': return '\u0110ang ho\u1ea1t \u0111\u1ed9ng'
    case 'draft': return 'B\u1ea3n nh\u00e1p'
    case 'closed': return '\u0110\u00e3 \u0111\u00f3ng'
    case 'paused': return 'T\u1ea1m d\u1eebng'
    case 'expired': return 'H\u1ebft h\u1ea1n'
    default: return '\u0110ang c\u1eadp nh\u1eadt'
  }
}

function normalizeEmployerJobListItem(job = {}) {
  const jobId = normalizeObjectId(job._id || job.id)
  return {
    id: jobId,
    backendId: jobId,
    title: repairText(job.title || 'Tin tuy\u1ec3n d\u1ee5ng ch\u01b0a \u0111\u1eb7t t\u00ean'),
    department: repairText(getJobCategoryNames(job)[0] || mapLevel(job.level)),
    type: mapJobType(job.job_type),
    workMode: mapJobType(job.job_type),
    location: repairText(job.location || '\u0110ang c\u1eadp nh\u1eadt'),
    postedAt: job.published_at || job.created_at || '',
    deadline: job.expired_at || '',
    status: mapEmployerJobStatus(job.status),
    rawStatus: job.status || '',
    moderationStatus: job.moderation_status || '',
    blockedReason: repairText(job.blocked_reason || ''),
    blockedAt: job.blocked_at || '',
    level: mapLevel(job.level),
    applicants: [],
    applicantsCount: Number(job.applications_count || job.total_applications || 0),
    latestApplication: null,
    packageType: 'G\u00f3i th\u01b0\u1eddng',
  }
}

function getPayloadTotal(payload, fallback = 0) {
  return Number(payload?.data?.pagination?.total ?? payload?.pagination?.total ?? fallback)
}

function getEmployerOverviewCacheKey() {
  return getAccessToken() || 'anonymous'
}

function readEmployerOverviewCache() {
  if (!employerOverviewCache) return null
  if (employerOverviewCache.key !== getEmployerOverviewCacheKey()) return null
  if (Date.now() - employerOverviewCache.time > EMPLOYER_OVERVIEW_CACHE_TTL) return null
  return employerOverviewCache.value
}

function writeEmployerOverviewCache(value) {
  employerOverviewCache = {
    key: getEmployerOverviewCacheKey(),
    time: Date.now(),
    value,
  }
  return value
}

function clearEmployerOverviewCache() {
  employerOverviewCache = null
}

function mapEmployerApplicationActivity(application, job) {
  const candidateName = repairText(application?.resume_snapshot?.full_name || '\u1ee8ng vi\u00ean m\u1edbi')
  const jobTitle = repairText(job?.title || 'v\u1ecb tr\u00ed tuy\u1ec3n d\u1ee5ng')
  const status = application?.status || 'submitted'
  const statusText = {
    submitted: '\u0111\u00e3 n\u1ed9p h\u1ed3 s\u01a1',
    reviewing: '\u0111ang \u0111\u01b0\u1ee3c xem x\u00e9t',
    shortlisted: 'v\u00e0o danh s\u00e1ch ti\u1ec1m n\u0103ng',
    interviewing: '\u0111ang ph\u1ecfng v\u1ea5n',
    rejected: '\u0111\u00e3 b\u1ecb t\u1eeb ch\u1ed1i',
    hired: '\u0111\u00e3 \u0111\u01b0\u1ee3c nh\u1eadn',
    withdrawn: '\u0111\u00e3 r\u00fat h\u1ed3 s\u01a1',
  }[status] || 'c\u00f3 c\u1eadp nh\u1eadt h\u1ed3 s\u01a1'

  return {
    id: application?._id || `${job?._id || job?.id}-${candidateName}-${application?.updated_at || application?.applied_at}`,
    title: `${candidateName} ${statusText} cho ${jobTitle}`,
    time: formatEmployerRelativeTime(application?.updated_at || application?.applied_at),
    timestamp: new Date(application?.updated_at || application?.applied_at || 0).getTime(),
    tone: status === 'hired' ? 'text-emerald-600' : status === 'interviewing' ? 'text-amber-600' : 'text-blue-600',
  }
}

export async function loadEmployerDashboardOverview({ force = false } = {}) {
  if (!force) {
    const cached = readEmployerOverviewCache()
    if (cached) return cached
  }

  let companyPayload = null
  try {
    companyPayload = await requestJson('/company/me', { auth: true, noCache: force })
  } catch (error) {
    if (error.status === 404) {
      return {
        needsCompanyProfile: true,
        company: null,
        stats: {
          totalJobs: 0,
          openJobs: 0,
          draftJobs: 0,
          closedJobs: 0,
          totalApplications: 0,
          interviewing: 0,
        },
        recentActivities: [],
      }
    }
    throw error
  }

  const company = companyPayload?.data || null
  if (company?.verified !== true) {
    return writeEmployerOverviewCache({
      needsCompanyProfile: false,
      needsAdminApproval: true,
      company,
      stats: {
        totalJobs: 0,
        openJobs: 0,
        draftJobs: 0,
        closedJobs: 0,
        totalApplications: 0,
        interviewing: 0,
      },
      recentActivities: [],
    })
  }

  const [jobsPayload, openPayload, draftPayload, closedPayload] = await Promise.all([
    requestJson(`/company/jobs?page=1&limit=${EMPLOYER_OVERVIEW_JOB_LIMIT}`, { auth: true, noCache: force }),
    requestJson('/company/jobs?page=1&limit=1&status=open', { auth: true, noCache: force }).catch(() => null),
    requestJson('/company/jobs?page=1&limit=1&status=draft', { auth: true, noCache: force }).catch(() => null),
    requestJson('/company/jobs?page=1&limit=1&status=closed', { auth: true, noCache: force }).catch(() => null),
  ])
  const jobs = getCompanyJobsFromPayload(jobsPayload)
  const totalJobs = Number(jobsPayload?.data?.pagination?.total || jobs.length)
  const openJobs = getPayloadTotal(openPayload, jobs.filter((job) => job.status === 'open').length)
  const draftJobs = getPayloadTotal(draftPayload, jobs.filter((job) => job.status === 'draft').length)
  const closedJobs = getPayloadTotal(closedPayload, jobs.filter((job) => job.status === 'closed').length)
  const jobsForApplications = jobs.slice(0, EMPLOYER_RECENT_JOB_LIMIT)

  const applicationResults = await Promise.all(
    jobsForApplications.map(async (job) => {
      const jobId = job?._id || job?.id
      if (!jobId) {
        return { job, applications: [], total: 0, interviewing: 0 }
      }

      const allPayload = await requestJson(
        `/company/jobs/${encodeURIComponent(jobId)}/applications?page=1&limit=${EMPLOYER_RECENT_APPLICATION_LIMIT}`,
        { auth: true, noCache: force },
      ).catch(() => null)
      const applications = getCompanyApplicationsFromPayload(allPayload)

      return {
        job,
        applications,
        total: getPayloadTotal(allPayload, applications.length),
        interviewing: applications.filter((application) => application?.status === 'interviewing').length,
      }
    }),
  )

  const totalApplications = applicationResults.reduce((sum, item) => sum + item.total, 0)
  const interviewing = applicationResults.reduce((sum, item) => sum + item.interviewing, 0)
  const recentActivities = applicationResults
    .flatMap((item) => item.applications.map((application) => mapEmployerApplicationActivity(application, item.job)))
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 5)

  return writeEmployerOverviewCache({
    needsCompanyProfile: false,
    needsAdminApproval: false,
    company,
    stats: {
      totalJobs,
      openJobs,
      draftJobs,
      closedJobs,
      totalApplications,
      interviewing,
    },
    recentActivities,
  })
}

export async function loadEmployerJobsList({ page = 1, limit = 5, status, keyword } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })

  if (status) params.set('status', status)
  if (keyword?.trim()) params.set('keyword', keyword.trim())

  const payload = await requestJson(`/company/jobs?${params.toString()}`, { auth: true })
  const rawJobs = getCompanyJobsFromPayload(payload)
  const jobs = await Promise.all(
    rawJobs.map(async (job) => {
      const normalizedJob = normalizeEmployerJobListItem(job)
      if (!normalizedJob.backendId) return normalizedJob

      try {
        const applicationsPayload = await requestJson(
          `/company/jobs/${encodeURIComponent(normalizedJob.backendId)}/applications?page=1&limit=3`,
          { auth: true },
        )
        const applications = getCompanyApplicationsFromPayload(applicationsPayload).map((application) =>
          normalizeEmployerApplicant(application),
        )
        const totalApplicants = getPayloadTotal(applicationsPayload, applications.length)

        return {
          ...normalizedJob,
          applicants: applications,
          applicantsCount: totalApplicants,
          latestApplication: applications[0] || null,
        }
      } catch {
        return normalizedJob
      }
    }),
  )

  return {
    jobs,
    pagination: payload?.data?.pagination || {
      page,
      limit,
      total: jobs.length,
      total_pages: 1,
    },
  }
}

export async function updateEmployerJobStatus(jobId, status) {
  if (!jobId) {
    throw new Error('Thiếu mã job.')
  }

  const payload = await requestJson(`/company/jobs/${encodeURIComponent(jobId)}/status`, {
    method: 'PATCH',
    auth: true,
    body: JSON.stringify({ status }),
  })

  clearJsonCacheByPath('/company/jobs')
  clearJsonCacheByPath(`/company/jobs/${encodeURIComponent(jobId)}`)
  clearEmployerOverviewCache()

  return payload?.data || null
}

export async function loadEmployerJobApplications({ jobId, status, page = 1, limit = 10 } = {}) {
  if (!jobId) {
    return {
      applications: [],
      pagination: { page, limit, total: 0, total_pages: 1 },
    }
  }

  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  })
  if (status) params.set('status', status)

  const payload = await requestJson(`/company/jobs/${encodeURIComponent(jobId)}/applications?${params.toString()}`, {
    auth: true,
  })
  const applications = getCompanyApplicationsFromPayload(payload).map((application) =>
    normalizeEmployerApplicant(application),
  )

  return {
    applications,
    pagination: payload?.data?.pagination || {
      page,
      limit,
      total: applications.length,
      total_pages: 1,
    },
  }
}

export async function loadEmployerReceivedApplications({ status, jobId, keyword = '', page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (status) params.set('status', status)
  if (jobId) params.set('job_id', jobId)
  if (keyword.trim()) params.set('keyword', keyword.trim())
  const { data } = await requestJson(`/company/applications?${params}`, { auth: true, noCache: true })
  return {
    ...data,
    applications: data.applications.map((application) => {
      const applicant = normalizeEmployerApplicant(application)
      return {
        ...applicant,
        jobId: normalizeObjectId(application.job?._id),
        jobTitle: application.job?.title || 'Tin tuyển dụng',
        jobLocation: application.job?.location || '',
        jobType: mapJobType(application.job?.job_type),
        jobLevel: mapLevel(application.job?.level),
        appliedTimeLabel: formatEmployerRelativeTime(applicant.appliedAt),
      }
    }),
  }
}

export async function reviewEmployerApplications(ids) {
  const payload = await requestJson('/company/applications/review', {
    method: 'PATCH',
    auth: true,
    body: JSON.stringify({ application_ids: ids }),
  })
  clearJsonCacheByPath('/company/jobs/')
  clearJsonCacheByPath('/company/applications/')
  clearEmployerOverviewCache()
  return payload.data
}

export async function loadEmployerApplicationDetail(applicationId) {
  if (!applicationId) {
    throw new Error('Thiếu mã hồ sơ ứng tuyển.')
  }

  const payload = await requestJson(`/company/applications/${encodeURIComponent(applicationId)}`, { auth: true })
  const detail = payload?.data || {}

  return {
    id: normalizeObjectId(detail?._id || detail?.id) || applicationId,
    applicationId: normalizeObjectId(detail?._id || detail?.id) || applicationId,
    status: detail?.status || 'submitted',
    statusLabel: mapEmployerApplicationStatus(detail?.status || 'submitted'),
    appliedAt: detail?.applied_at || '',
    updatedAt: detail?.updated_at || '',
    coverLetter: detail?.cover_letter || '',
    resumeSnapshot: detail?.resume_snapshot || {},
    candidate: detail?.candidate || null,
    job: detail?.job || null,
  }
}

export async function updateEmployerApplicationStatus(applicationId, status) {
  if (!applicationId) {
    throw new Error('Thiếu mã hồ sơ ứng tuyển.')
  }

  const payload = await requestJson(`/company/applications/${encodeURIComponent(applicationId)}/status`, {
    method: 'PATCH',
    auth: true,
    body: JSON.stringify({ status }),
  })

  clearJsonCacheByPath('/company/jobs/')
  clearJsonCacheByPath('/company/applications/')
  clearEmployerOverviewCache()

  return payload?.data || null
}

export async function getOwnCompany() {
  const response = await requestJson('/company/me', { auth: true, noCache: true })
  return response.data
}

export async function updateOwnCompany(changes) {
  const response = await requestJson('/company', { method: 'PATCH', auth: true, body: JSON.stringify(changes) })
  clearEmployerOverviewCache()
  clearJsonCacheByPath('/company/me')
  clearJsonCacheByPath('/companies')
  return response.data
}

export async function createCompanyProfile(payload) {
  const body = {
    company_name: String(payload?.company_name || '').trim(),
    address: String(payload?.address || '').trim(),
  }

  const website = String(payload?.website || '').trim()
  const logo = String(payload?.logo || '').trim()
  const description = String(payload?.description || '').trim()

  if (website) body.website = website
  if (logo) body.logo = logo
  if (description) body.description = description

  const response = await requestJson('/company', {
    method: 'POST',
    auth: true,
    body: JSON.stringify(body),
  })

  clearEmployerOverviewCache()
  clearJsonCacheByPath('/company')
  return response?.data
}

async function loadFavoriteRows() {
  const rows = []
  let page = 1
  let pages
  do {
    const { data } = await requestJson(`/user/favorite-jobs?page=${page}&limit=100`, { auth: true })
    rows.push(...(Array.isArray(data?.jobs) ? data.jobs : []))
    pages = data?.pagination?.total_pages || 1
    page += 1
  } while (page <= pages)
  return rows
}

export async function loadFavoriteJobs() {
  return (await loadFavoriteRows()).map(({ job, company, favorited_at }) => ({
    ...normalizePublicJob({ ...job, company }),
    savedAt: favorited_at,
  }))
}

export async function loadSimilarFavoriteJobs(page, limit) {
  const { data } = await requestJson(`/user/favorite-jobs/similar?page=${page}&limit=${limit}`, { auth: true })
  return { jobs: (data?.jobs || []).map(normalizePublicJob), hasNext: data?.has_next === true }
}

export async function loadFavoriteIds() {
  const token = getAccessToken()
  if (
    favoriteIdsCache &&
    favoriteIdsCache.token === token &&
    Date.now() - favoriteIdsCache.time < FAVORITE_CACHE_TTL
  ) {
    return favoriteIdsCache.ids
  }

  const ids = (await loadFavoriteRows()).map((item) => item.job_id).filter(Boolean)
  favoriteIdsCache = { token, time: Date.now(), ids }
  return ids
}

export async function toggleFavoriteJob(jobId, shouldFavorite) {
  const token = getAccessToken()
  if (!token) {
    throw new Error('Bạn cần đăng nhập để lưu công việc.')
  }

  if (shouldFavorite) {
    await requestJson(`/user/favorite-jobs/${jobId}`, { method: 'POST', auth: true })
  } else {
    await requestJson(`/user/favorite-jobs/${jobId}`, { method: 'DELETE', auth: true })
  }

  favoriteIdsCache = null
  clearJsonCacheByPath('/user/favorite-jobs')
  return true
}

function normalizeUploadedResume(item = {}) {
  const resumeId = normalizeObjectId(item._id || item.id || item.resume_id)
  const fileSource = `${item.cv_url || ''} ${item.title || ''}`
  const extensionMatch = fileSource.match(/\.(pdf|docx?)(?:[?#\s].*)?$/i)

  return {
    id: resumeId,
    title: item.title || 'CV chưa đặt tên',
    cvUrl: item.cv_url || '',
    fileType: String(item.file_type || extensionMatch?.[1] || 'CV').toUpperCase(),
    fileSizeBytes: Number.isFinite(item.file_size_bytes) ? item.file_size_bytes : null,
    usedInApplications: Number(item.used_in_applications) || 0,
    isDefault: Boolean(item.is_default),
    status: item.status || 'active',
    createdAt: item.created_at || '',
    updatedAt: item.updated_at || '',
  }
}

export async function loadUserResumeLibrary({ redirectOnUnauthorized = true, throwOnError = false } = {}) {
  try {
    const payload = await requestJson('/user/resumes', { auth: true, redirectOnUnauthorized, noCache: true })
    const items = Array.isArray(payload?.data) ? payload.data : []
    const totalSizeBytes = Number(payload?.meta?.total_size_bytes)
    const fileSizeKnownCount = Number(payload?.meta?.file_size_known_count)

    return {
      resumes: items.map(normalizeUploadedResume),
      maxCount: Number(payload?.meta?.max_count) || 5,
      totalSizeBytes: Number.isFinite(totalSizeBytes) ? totalSizeBytes : null,
      fileSizeKnownCount: Number.isFinite(fileSizeKnownCount) ? fileSizeKnownCount : null,
    }
  } catch (error) {
    if (throwOnError) throw error
    return { resumes: [], maxCount: 5, totalSizeBytes: null, fileSizeKnownCount: null }
  }
}

export async function loadUserUploadedCvs(options = {}) {
  const library = await loadUserResumeLibrary(options)
  return library.resumes
}

export async function loadUserResumeDetail(resumeId) {
  const normalizedResumeId = normalizeObjectId(resumeId).trim()
  if (!isMongoObjectId(normalizedResumeId)) {
    throw new Error('CV duoc chon khong co ma hop le.')
  }

  const payload = await requestJson(`/user/resumes/${normalizedResumeId}`, { auth: true })
  return normalizeUploadedResume(payload?.data || {})
}

export async function setUserDefaultResume(cvId) {
  await requestJson(`/user/resumes/${cvId}/default`, { method: 'PATCH', auth: true })
  return true
}

export async function deleteUserUploadedCv(cvId) {
  await requestJson(`/user/resumes/${cvId}`, { method: 'DELETE', auth: true })
  return true
}

export async function uploadUserResume({ title, file, isDefault = false, onProgress } = {}) {
  if (!title?.trim()) {
    throw new Error('Vui lòng nhập tên CV.')
  }
  if (!file) {
    throw new Error('Vui lòng chọn file CV.')
  }

  const fileType = file.name.split('.').pop()?.toUpperCase()
  if (!['PDF', 'DOC', 'DOCX'].includes(fileType)) {
    throw new Error('Chỉ hỗ trợ file PDF, DOC hoặc DOCX.')
  }
  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 64 * 1024 * 1024) {
    throw new Error('File CV phải lớn hơn 0 byte và không vượt quá 64 MB.')
  }

  const token = getAccessToken()
  if (!token) {
    throw new Error('Bạn cần đăng nhập để upload CV.')
  }

  const uploadedFiles = await uploadFiles('userResume', {
    files: [file],
    headers: {
      Authorization: `Bearer ${token}`,
    },
    onUploadProgress: ({ progress }) => {
      if (typeof onProgress === 'function') {
        onProgress(Math.round(progress))
      }
    },
  })

  const uploadedFile = uploadedFiles?.[0]
  const cvUrl = uploadedFile?.url || uploadedFile?.serverData?.url
  const fileKey = uploadedFile?.key || uploadedFile?.serverData?.key
  const fileSizeBytes = Number(uploadedFile?.serverData?.size || uploadedFile?.size || file.size)

  if (!cvUrl || !fileKey || !Number.isFinite(fileSizeBytes) || fileSizeBytes <= 0) {
    throw new Error('Upload CV thành công nhưng thiếu URL hoặc file key.')
  }

  const response = await requestJson('/user/resumes', {
    method: 'POST',
    auth: true,
    body: JSON.stringify({
      title: title.trim(),
      cv_url: cvUrl,
      resume_file_key: fileKey,
      file_type: fileType,
      file_size_bytes: fileSizeBytes,
      is_default: Boolean(isDefault),
    }),
  })

  const item = response?.data
  const resumeId = normalizeObjectId(item?._id || item?.id || item?.resume_id)
  if (!resumeId) {
    throw new Error('Khong the luu thong tin CV sau khi upload.')
  }

  return {
    id: resumeId,
    title: item.title || title.trim(),
    cvUrl: item.cv_url || cvUrl,
    fileType,
    fileSizeBytes,
    usedInApplications: 0,
    isDefault: Boolean(item.is_default),
    status: item.status || 'active',
    createdAt: item.created_at || '',
    updatedAt: item.updated_at || '',
  }
}
