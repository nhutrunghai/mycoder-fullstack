import ListSizeControl from '../../components/ListSizeControl.jsx'
import useScrollList from '../../hooks/useScrollList.js'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import Toast from '../../components/Toast.jsx'
import {
  getCompanyJob,
  getCompanyPromotionPlans,
  purchaseCompanyJobPromotion,
} from '../../api/companyService.js'
import { loadEmployerJobApplications, loadEmployerJobsList, updateEmployerJobStatus } from '../../data/apiClient.js'
import { formatDate, statusOptions } from './employerData.js'
import { formatCurrencyVi as formatMoney } from '../../utils/formatters.js'
import { getPromotionTypeLabel } from '../../features/job-promotions/presentation.js'
import './employer-job-list.css'

const defaultJobsPerPage = 3
const pageSizeOptions = [3, 5, 10, 20, 50]

const statusApiMap = {
  'Đang hoạt động': 'open',
  'Bản nháp': 'draft',
  'Tạm dừng': 'paused',
  'Đã đóng': 'closed',
  'Hết hạn': 'expired',
}

const reverseStatusMap = {
  open: 'Đang hoạt động',
  draft: 'Bản nháp',
  paused: 'Tạm dừng',
  closed: 'Đã đóng',
  expired: 'Hết hạn',
}

const editableJobStatuses = [
  { value: 'draft', label: 'Bản nháp' },
  { value: 'open', label: 'Đang hoạt động' },
  { value: 'paused', label: 'Tạm dừng' },
  { value: 'closed', label: 'Đã đóng' },
]

function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 1) return [1]
  const pages = new Set([1, totalPages, currentPage, currentPage - 1, currentPage + 1])
  const filtered = Array.from(pages).filter((page) => page >= 1 && page <= totalPages).sort((a, b) => a - b)
  const items = []

  for (let index = 0; index < filtered.length; index += 1) {
    const page = filtered[index]
    const previous = filtered[index - 1]
    if (previous && page - previous > 1) items.push('ellipsis')
    items.push(page)
  }

  return items
}

function getJobStatusClass(status) {
  switch (status) {
    case 'Đang hoạt động':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700'
    case 'Bản nháp':
      return 'border-amber-200 bg-amber-50 text-amber-700'
    case 'Tạm dừng':
      return 'border-sky-200 bg-sky-50 text-sky-700'
    case 'Đã đóng':
      return 'border-slate-200 bg-slate-100 text-slate-700'
    case 'Hết hạn':
      return 'border-rose-200 bg-rose-50 text-rose-700'
    default:
      return 'border-slate-200 bg-slate-50 text-slate-600'
  }
}

function formatCompactTime(value) {
  if (!value) return 'Chưa có cập nhật'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa có cập nhật'
  return date.toLocaleDateString('vi-VN')
}

function getPromotionBlockedReason(job, plans, plansLoading, plansError) {
  if (!job?.backendId) return 'Tin tuyển dụng này chưa có mã backend hợp lệ.'
  if (plansLoading) return 'Hệ thống đang tải danh sách gói quảng cáo. Hãy thử lại sau ít giây.'
  if (plansError) return plansError
  if (!Array.isArray(plans) || plans.length === 0) return 'Hiện chưa có gói quảng cáo khả dụng cho tài khoản này.'
  if (job.moderationStatus === 'blocked') return 'Job này đang bị admin chặn nên không thể mua gói quảng cáo.'
  if (job.rawStatus !== 'open') return 'Chỉ job đang mở tuyển dụng mới có thể mua gói quảng cáo.'

  const deadlineTime = job.deadline ? new Date(job.deadline).getTime() : NaN
  if (!Number.isNaN(deadlineTime) && deadlineTime <= Date.now()) {
    return 'Job này đã hết hạn nên không thể mua gói quảng cáo.'
  }

  return ''
}

function JobActionButton({ icon, label, className, ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold whitespace-nowrap transition ${className}`}
      {...props}
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[15px]">{icon}</span>
      <span>{label}</span>
    </button>
  )
}

function PromotionPurchaseModal({ job, plans, isLoadingPlans, submitting, onClose, onSubmit }) {
  const [selectedPlanId, setSelectedPlanId] = useState(plans[0]?._id || '')
  const [durationDays, setDurationDays] = useState(String(plans[0]?.min_duration_days || 1))

  if (!job) return null

  const selectedPlan = plans.find((plan) => plan._id === selectedPlanId) || plans[0] || null
  const minDays = Number(selectedPlan?.min_duration_days || 1)
  const maxDays = Number(selectedPlan?.max_duration_days || 90)
  const dailyPrice = Number(selectedPlan?.daily_price || 0)
  const totalAmount = Math.max(minDays, Number(durationDays || minDays)) * dailyPrice

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Mua quảng cáo</p>
            <h3 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">{job.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{job.location || 'Chưa có địa điểm'} • {job.level || 'Chưa có cấp bậc'}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_300px]">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault()
              onSubmit({
                plan_id: selectedPlan?._id,
                duration_days: Number(durationDays || minDays),
              })
            }}
          >
            <label className="block">
              <span className="mb-2 block text-sm font-semibold text-slate-700">Gói quảng cáo</span>
              <select
                value={selectedPlan?._id || ''}
                onChange={(event) => {
                  const nextPlan = plans.find((plan) => plan._id === event.target.value)
                  setSelectedPlanId(event.target.value)
                  setDurationDays(String(nextPlan?.min_duration_days || 1))
                }}
                disabled={isLoadingPlans || submitting}
                className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 text-[15px] font-semibold outline-none transition focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
              >
                {plans.map((plan) => (
                  <option key={plan._id} value={plan._id}>
                    {plan.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-1 gap-4">
              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-slate-700">Số ngày quảng cáo</span>
                <input
                  type="number"
                  min={minDays}
                  max={maxDays}
                  value={durationDays}
                  onChange={(event) => setDurationDays(event.target.value)}
                  disabled={isLoadingPlans || submitting}
                  className="h-11 w-full rounded-lg border border-slate-200 bg-slate-50 px-4 text-[15px] font-semibold outline-none transition focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
                />
              </label>

            </div>

            <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-700">
              Số tiền sẽ trừ trực tiếp từ ví của tài khoản employer sau khi mua thành công.
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isLoadingPlans || !selectedPlan || submitting}
                className="inline-flex h-11 flex-1 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Đang xử lý...' : 'Xác nhận mua'}
              </button>
            </div>
          </form>

          <aside className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <h4 className="text-base font-bold text-slate-900">Tóm tắt gói mua</h4>
            {isLoadingPlans ? (
              <p className="mt-3 text-sm font-medium text-slate-500">Đang tải bảng giá...</p>
            ) : selectedPlan ? (
              <div className="mt-4 space-y-3">
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[12px] font-semibold text-slate-500">Loại gói</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{selectedPlan.name}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[12px] font-semibold text-slate-500">Đơn giá mỗi ngày</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{formatMoney(selectedPlan.daily_price, selectedPlan.currency)}</p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-4 py-3">
                  <p className="text-[12px] font-semibold text-slate-500">Thời lượng hợp lệ</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800">{selectedPlan.min_duration_days} - {selectedPlan.max_duration_days} ngày</p>
                </div>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-700">Tổng thanh toán</p>
                  <p className="mt-1 text-lg font-extrabold text-emerald-700">{formatMoney(totalAmount, selectedPlan.currency)}</p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-sm font-medium text-slate-500">Chưa có plan khả dụng.</p>
            )}
          </aside>
        </div>
      </div>
    </div>
  )
}

function ApplicantPreviewModal({ job, applications, isLoading, error, onClose, onOpenDetail }) {
  if (!job) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[2px]">
      <div className="max-h-[85vh] w-full max-w-3xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Danh sách hồ sơ</p>
            <h3 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">{job.title}</h3>
            <p className="mt-1 text-sm text-slate-500">{Number(job.applicantsCount || 0)} ứng viên từ company applications API</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="max-h-[calc(85vh-90px)] overflow-y-auto px-5 py-4">
          {isLoading && <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-500">Đang tải danh sách ứng viên...</div>}

          {!isLoading && error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-6 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {!isLoading && !error && applications.length === 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-500">
              Job này hiện chưa có hồ sơ nào từ backend.
            </div>
          )}

          {!isLoading && !error && applications.length > 0 && (
            <div className="space-y-3">
              {applications.map((application) => (
                <article key={application.applicationId || application.id} className="rounded-lg border border-slate-200 bg-white px-4 py-4 shadow-sm">
                  <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-3">
                        <div className={`flex h-11 w-11 items-center justify-center rounded-full text-xs font-bold ${application.tone}`}>
                          {application.initials}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900">{application.name}</p>
                          <p className="truncate text-sm text-slate-500">{application.email || 'Không có email trong snapshot'}</p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600">
                        {application.statusLabel}
                      </span>
                      <span className="text-xs text-slate-400">{formatCompactTime(application.updatedAt || application.appliedAt)}</span>
                      <button
                        type="button"
                        onClick={() => onOpenDetail(application.applicationId)}
                        className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-blue-600"
                      >
                        Xem chi tiết
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function BlockedReasonModal({ jobTitle, reason, isLoading, onClose }) {
  if (!jobTitle) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_30px_80px_-40px_rgba(15,23,42,0.45)]">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Lý do admin chặn</p>
            <h3 className="mt-1 text-xl font-extrabold tracking-tight text-slate-900">{jobTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="px-5 py-4">
          {isLoading ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-sm font-medium text-slate-500">
              Đang tải lý do chặn...
            </div>
          ) : (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-4 text-sm font-semibold leading-6 text-rose-700">
              {reason}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function EmployerJobList() {
  const navigate = useNavigate()
  const location = useLocation()
  const [jobs, setJobs] = useState([])
  const [keyword, setKeyword] = useState(() => new URLSearchParams(location.search).get('keyword') || '')
  const [status, setStatus] = useState(statusOptions[0])
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultJobsPerPage)
  const [pagination, setPagination] = useState({ page: 1, limit: defaultJobsPerPage, total: 0, total_pages: 1 })
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [highlightId, setHighlightId] = useState(location.state?.createdJobId ?? location.state?.updatedJobId ?? null)
  const [toast, setToast] = useState(location.state?.toast ?? null)
  const [statusUpdatingId, setStatusUpdatingId] = useState('')
  const [previewJob, setPreviewJob] = useState(null)
  const [previewApplications, setPreviewApplications] = useState([])
  const [previewLoading, setPreviewLoading] = useState(false)
  const [previewError, setPreviewError] = useState('')
  const [reasonModal, setReasonModal] = useState({ open: false, jobTitle: '', reason: '', loading: false })
  const [promotionPlans, setPromotionPlans] = useState([])
  const [plansLoading, setPlansLoading] = useState(true)
  const [plansError, setPlansError] = useState('')
  const [stats, setStats] = useState(null)
  const [level, setLevel] = useState('')
  const [sort, setSort] = useState('newest')
  const [revision, setRevision] = useState(0)
  const [promotionModalJob, setPromotionModalJob] = useState(null)
  const [promotionSubmitting, setPromotionSubmitting] = useState(false)

  useEffect(() => {
    let active = true
    const timeoutId = window.setTimeout(async () => {
      setIsLoading(true)
      setError('')

      try {
        const data = await loadEmployerJobsList({
          page: currentPage,
          limit: pageSize === 'all' ? 20 : pageSize,
          status: statusApiMap[status],
          keyword,
          level,
          sort,
        })
        if (!active) return
        setJobs(data.jobs)
        setPagination(data.pagination)
        setStats(data.stats)
      } catch (loadError) {
        if (!active) return
        setJobs([])
        setPagination({ page: 1, limit: pageSize, total: 0, total_pages: 1 })
        setError(loadError.message || 'Không thể tải danh sách job từ backend.')
      } finally {
        if (active) setIsLoading(false)
      }
    }, keyword.trim() ? 350 : 0)

    return () => {
      active = false
      window.clearTimeout(timeoutId)
    }
  }, [currentPage, keyword, pageSize, status, level, sort, revision])

  useEffect(() => {
    setHighlightId(location.state?.createdJobId ?? location.state?.updatedJobId ?? location.state?.focusJobId ?? null)
  }, [location.state])

  useEffect(() => {
    if (!location.state?.toast) return
    setToast(location.state.toast)

    const { toast: _toast, ...nextState } = location.state
    navigate(location.pathname, {
      replace: true,
      state: Object.keys(nextState).length ? nextState : null,
    })
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    if (!highlightId) return undefined
    const timeoutId = window.setTimeout(() => setHighlightId(null), 3500)
    return () => window.clearTimeout(timeoutId)
  }, [highlightId])

  useEffect(() => {
    let active = true

    getCompanyPromotionPlans()
      .then((data) => {
        if (!active) return
        setPromotionPlans(Array.isArray(data?.plans) ? data.plans : [])
        setPlansError('')
      })
      .catch((loadError) => {
        if (!active) return
        setPromotionPlans([])
        setPlansError(loadError.message || 'Kh?ng th? t?i danh s?ch g?i qu?ng c?o.')
      })
      .finally(() => {
        if (active) setPlansLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const statCards = [
    ['Tổng tin tuyển dụng', stats?.total, 'Tất cả tin đã tạo'],
    ['Đang đăng tuyển', stats?.visible, 'Đang hiển thị trên website'],
    ['Tổng số hồ sơ', stats?.applications, 'Đơn ứng tuyển đã nhận'],
    ['Tin đang quảng cáo', stats?.promoted, 'Đang được ưu tiên hiển thị'],
  ]
  const totalJobs = Number(pagination.total || 0)
  const more = useScrollList({
    enabled: pageSize === 'all' && !isLoading && !error && pagination.limit === 20 && pagination.page === 1,
    rows: jobs, pagination, scope: JSON.stringify([keyword,status,level,sort,revision]),
    loadPage: async page => (await loadEmployerJobsList({ page, limit:20, status:statusApiMap[status], keyword, level, sort })).jobs,
  })
  const totalPages = Math.max(1, Number(pagination.total_pages || 1))
  const paginationItems = useMemo(() => buildPaginationItems(currentPage, totalPages), [currentPage, totalPages])

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  const handleEditJob = (job) => {
    navigate('/employer-post-job', { state: { editJobId: job.backendId || job.id } })
  }

  const handleOpenPromotionPurchase = (job) => {
    const blockedReason = getPromotionBlockedReason(job, promotionPlans, plansLoading, plansError)
    if (blockedReason) {
      setToast({ type: 'error', message: blockedReason })
      return
    }
    setPromotionModalJob(job)
  }

  const handleSubmitPromotionPurchase = async (payload) => {
    if (!promotionModalJob?.backendId) return

    const blockedReason = getPromotionBlockedReason(promotionModalJob, promotionPlans, plansLoading, plansError)
    if (blockedReason) {
      setToast({ type: 'error', message: blockedReason })
      return
    }

    setPromotionSubmitting(true)
    try {
      const result = await purchaseCompanyJobPromotion(promotionModalJob.backendId, payload)
      const promotion = result?.promotion

      setRevision(value => value + 1)

      setPromotionModalJob(null)
      setToast({
        type: 'success',
        message: `Đã mua quảng cáo cho job "${promotionModalJob.title}".`,
      })

      if (promotion?._id) {
        navigate(`/employer-job-promotions/${promotion._id}`)
      }
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể mua quảng cáo cho job.' })
    } finally {
      setPromotionSubmitting(false)
    }
  }

  const handleJobStatusChange = async (job, nextStatus) => {
    if (!job?.backendId || !nextStatus || nextStatus === job.rawStatus) return

    setStatusUpdatingId(job.id)
    try {
      const updatedJob = await updateEmployerJobStatus(job.backendId, nextStatus)
      const nextModerationStatus = updatedJob?.moderation_status || job.moderationStatus
      setJobs((prev) =>
        prev.map((item) =>
          item.id === job.id
            ? {
                ...item,
                rawStatus: nextStatus,
                status: reverseStatusMap[nextStatus] || item.status,
                moderationStatus: nextModerationStatus || item.moderationStatus,
              }
            : item,
        ),
      )
      setRevision(value => value + 1)
      setToast({ type: 'success', message: `Đã cập nhật trạng thái tin "${job.title}".` })
    } catch (updateError) {
      setToast({ type: 'error', message: updateError.message || 'Không thể cập nhật trạng thái job.' })
    } finally {
      setStatusUpdatingId('')
    }
  }

  const handleOpenPreview = async (job) => {
    setPreviewJob(job)
    setPreviewApplications([])
    setPreviewError('')
    setPreviewLoading(true)

    try {
      const data = await loadEmployerJobApplications({
        jobId: job.backendId || job.id,
        page: 1,
        limit: 20,
      })
      setPreviewApplications(data.applications || [])
    } catch (loadError) {
      setPreviewError(loadError.message || 'Không thể tải danh sách ứng viên.')
    } finally {
      setPreviewLoading(false)
    }
  }

  const handleOpenBlockedReason = async (job) => {
    if (!job) return

    if (job.blockedReason) {
      setReasonModal({
        open: true,
        jobTitle: job.title,
        reason: job.blockedReason,
        loading: false,
      })
      return
    }

    setReasonModal({
      open: true,
      jobTitle: job.title,
      reason: '',
      loading: true,
    })
    try {
      const response = await getCompanyJob(job.backendId || job.id)
      const blockedReason =
        response?.data?.blocked_reason ||
        response?.blocked_reason ||
        response?.data?.job?.blocked_reason ||
        ''

      setReasonModal({
        open: true,
        jobTitle: job.title,
        reason: blockedReason || 'Admin chưa nhập lý do chặn cho job này.',
        loading: false,
      })

      if (blockedReason) {
        setJobs((prev) =>
          prev.map((item) =>
            item.id === job.id
              ? {
                  ...item,
                  blockedReason,
                }
              : item,
          ),
        )
      }
    } catch {
      setReasonModal({
        open: true,
        jobTitle: job.title,
        reason: 'Không tải được lý do từ backend. Admin có thể chưa nhập lý do chặn cho job này.',
        loading: false,
      })
    }
  }

  return (
    <div className="employer-dashboard-page">
      <Toast toast={toast} onClose={() => setToast(null)} />

      <ApplicantPreviewModal
        job={previewJob}
        applications={previewApplications}
        isLoading={previewLoading}
        error={previewError}
        onClose={() => setPreviewJob(null)}
        onOpenDetail={(applicationId) => navigate(`/employer-received-cv/${applicationId}`)}
      />
      <BlockedReasonModal
        jobTitle={reasonModal.open ? reasonModal.jobTitle : ''}
        reason={reasonModal.reason}
        isLoading={reasonModal.loading}
        onClose={() => setReasonModal({ open: false, jobTitle: '', reason: '', loading: false })}
      />
      <PromotionPurchaseModal
        job={promotionModalJob}
        plans={promotionPlans}
        isLoadingPlans={plansLoading}
        submitting={promotionSubmitting}
        onClose={() => setPromotionModalJob(null)}
        onSubmit={handleSubmitPromotionPurchase}
      />

      <div className="ej-list">
        <section className="ej-kpis" aria-label="Thống kê tin tuyển dụng">
          {statCards.map(([label, number, caption]) => <article key={label}>
            <div className="ej-kpi-title"><h2>{label}</h2>{label === 'Tin đang quảng cáo' && number > 0 && <span className="ej-kpi-badge">{number} tin nổi bật</span>}</div><strong>{number ?? '–'}</strong><p>{caption}</p>
          </article>)}
        </section>
        <div className="ej-tools">
          <nav className="ej-tabs" aria-label="Lọc theo trạng thái">
            {statusOptions.filter(label => statusApiMap[label] !== 'expired' || stats?.by_status?.expired || status === label).map(label =>
              <button key={label} type="button" aria-pressed={status === label} onClick={() => { setStatus(label); setCurrentPage(1) }}>
                {statusApiMap[label] ? label : 'Tất cả'} ({stats ? stats.by_status[statusApiMap[label]] ?? (statusApiMap[label] ? 0 : stats.total) : '–'})
              </button>)}
          </nav>
          <div className="ej-filters">
            <label className="ej-search"><span aria-hidden="true" className="material-symbols-outlined">search</span>
              <input aria-label="Tìm tin tuyển dụng" type="search" maxLength={100} value={keyword} placeholder="Tìm kiếm theo tên công việc, từ khóa..." onChange={e=>{setKeyword(e.target.value);setCurrentPage(1)}}/>
            </label>
            <label>Trạng thái: <select aria-label="Trạng thái" value={status} onChange={e=>{setStatus(e.target.value);setCurrentPage(1)}}>
              {statusOptions.map(label=><option key={label} value={label}>{statusApiMap[label] ? label : 'Tất cả'}</option>)}</select></label>
            <label>Cấp bậc: <select aria-label="Cấp bậc" value={level} onChange={e=>{setLevel(e.target.value);setCurrentPage(1)}}>
              <option value="">Tất cả</option>{['Intern','Fresher','Junior','Middle','Senior','Lead','Manager'].map(name=><option key={name} value={name.toLowerCase()}>{name}</option>)}</select></label>
            <label>Sắp xếp: <select aria-label="Sắp xếp" value={sort} onChange={e=>{setSort(e.target.value);setCurrentPage(1)}}>
              <option value="newest">Mới nhất</option><option value="views">Lượt xem cao nhất</option><option value="updated">Mới cập nhật</option></select></label>
            <Link className="ej-primary" to="/employer-post-job"><span aria-hidden="true" className="material-symbols-outlined">add</span>Đăng tin tuyển dụng mới</Link>
          </div>
        </div>
        <section className="ej-results" aria-label="Danh sách tin tuyển dụng" aria-busy={isLoading}>
          {error ? <p role="alert" className="ej-message">{error} <button onClick={()=>setRevision(n=>n+1)}>Thử lại</button></p>
            : isLoading ? <p role="status" className="ej-message">Đang tải tin tuyển dụng…</p>
            : !more.rows.length ? <p className="ej-message">Không tìm thấy tin tuyển dụng.</p> : more.rows.map(job=>{
              const blocked = job.moderationStatus === 'blocked'
              return <article key={job.id} className={`ej-row ${highlightId === job.id ? 'ej-highlight' : ''}`}>
                <div className="ej-info">
                  <div className="ej-title"><h3>{job.title}</h3>{job.promotion && <span className="ej-promo"><i className="material-symbols-outlined" aria-hidden="true">local_fire_department</i>Đang quảng cáo</span>}</div>
                  <div className="ej-tags">{[job.level,job.type,job.location].filter(Boolean).map((value,i)=><span key={i}>{value}</span>)}
                    {job.promotion && <small>{getPromotionTypeLabel(job.promotion.type)} đến {formatDate(job.promotion.ends_at)}</small>}
                  </div>
                  <p>Ngày đăng: {formatDate(job.postedAt)} <b aria-hidden="true">·</b> Hạn nộp: {formatDate(job.deadline)}</p>
                  <div className="ej-badges"><span className={`ej-status ${getJobStatusClass(job.status)}`}>● {job.status}</span>
                    {blocked ? <button className="ej-blocked" onClick={()=>handleOpenBlockedReason(job)}>Bị chặn · Xem lý do</button> : <span className="ej-approved"><i className="material-symbols-outlined" aria-hidden="true">check_circle</i> Đã duyệt</span>}
                  </div>
                </div>
                <div className="ej-metrics">
                  <div><small>Ứng viên</small><strong>{job.applicantsCount}</strong> hồ sơ
                    {job.applicantsCount > 0 && <button onClick={()=>handleOpenPreview(job)}>Xem {job.applicantsCount} hồ sơ →</button>}</div>
                  <div><small>Lượt xem</small><strong>{job.views.toLocaleString('vi-VN')}</strong> lượt</div>
                  <div><small>Lượt nộp</small><strong>{job.applicantsCount}</strong> đơn</div>
                </div>
                <div className="ej-actions">
                  <select aria-label={`Trạng thái tin ${job.title}`} value={job.rawStatus} disabled={statusUpdatingId === job.id || job.rawStatus === 'expired'} onChange={e=>handleJobStatusChange(job,e.target.value)}>
                    {job.rawStatus === 'expired' && <option value="expired">Hết hạn</option>}
                    {editableJobStatuses.map(item=><option key={item.value} value={item.value}>{item.label}</option>)}
                  </select>
                  <div className="ej-buttons">
                    <JobActionButton icon="group" label={`Xem hồ sơ (${job.applicantsCount})`} className="ej-review" onClick={()=>handleOpenPreview(job)}/>
                    <JobActionButton icon="edit" label="Sửa tin" className="" onClick={()=>handleEditJob(job)}/>
                    <JobActionButton icon="campaign" label="Quảng cáo" className="" onClick={()=>job.promotion ? navigate(`/employer-job-promotions/${job.promotion._id}`) : handleOpenPromotionPurchase(job)}/>
                  </div>
                </div>
              </article>
            })}
        </section>
        <footer className="ej-footer">
          <span>{pageSize === 'all' ? `Đã tải ${more.rows.length} / ${totalJobs} tin tuyển dụng` : totalJobs ? `Hiển thị ${(currentPage-1)*pageSize+1} - ${Math.min(currentPage*pageSize,totalJobs)} trong ${totalJobs} tin tuyển dụng` : '0 tin tuyển dụng'}</span>
          {pageSize !== 'all' && <nav aria-label="Phân trang"><button disabled={currentPage===1} onClick={()=>setCurrentPage(n=>n-1)}>‹ Trước</button>
            {paginationItems.map((item,i)=>item==='ellipsis'?<span key={`gap-${i}`}>…</span>:<button key={item} aria-current={item===currentPage?'page':undefined} onClick={()=>setCurrentPage(item)}>{item}</button>)}
            <button disabled={currentPage>=totalPages} onClick={()=>setCurrentPage(n=>n+1)}>Sau ›</button></nav>}
          <ListSizeControl value={pageSize} sizes={pageSizeOptions} unit="tin" more={more} onChange={value=>{setPageSize(value);setCurrentPage(1)}} />
        </footer>
      </div>
    </div>
  )
}
