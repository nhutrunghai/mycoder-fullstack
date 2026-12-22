import { useEffect, useRef, useState } from 'react'
import JobPagination from '../components/JobPagination.jsx'
import ListSizeControl from '../components/ListSizeControl.jsx'
import useScrollList from '../hooks/useScrollList.js'
import { Link } from 'react-router-dom'
import DashboardSidebar from '../components/DashboardSidebar.jsx'
import CandidateDashboardHeader from '../components/CandidateDashboardHeader.jsx'
import useDashboardTheme from '../hooks/useDashboardTheme.js'
import UserAvatar from '../components/UserAvatar.jsx'
import { loadAppliedJobs, withdrawAppliedJob } from '../data/apiClient.js'
import './job-list.css'

const statusOptions = [
  { value: 'all', label: 'Tất cả' },
  { value: 'submitted', label: 'Chờ duyệt' },
  { value: 'reviewing', label: 'Đang xem xét' },
  { value: 'shortlisted', label: 'Phù hợp' },
  { value: 'interviewing', label: 'Phỏng vấn' },
  { value: 'hired', label: 'Được nhận' },
  { value: 'rejected', label: 'Từ chối' },
  { value: 'withdrawn', label: 'Đã rút' },
]

const timeOptions = [
  { value: '30', label: '30 ngày qua' },
  { value: '90', label: '90 ngày qua' },
  { value: 'all', label: 'Tất cả thời gian' },
]

const salaryOptions = [
  { value: 'all', label: 'Mức lương' },
  { value: 'negotiable', label: 'Thỏa thuận' },
  { value: 'under-20', label: 'Dưới 20M' },
  { value: '20-40', label: '20M - 40M' },
  { value: 'above-40', label: 'Trên 40M' },
]

const statusLabels = {
  submitted: 'Đã nộp',
  reviewing: 'Đang xử lý',
  shortlisted: 'Phù hợp',
  interviewing: 'Phỏng vấn',
  hired: 'Được nhận',
  rejected: 'Từ chối',
  withdrawn: 'Đã rút hồ sơ',
}

const withdrawableStatuses = new Set(['submitted', 'reviewing', 'shortlisted', 'interviewing'])

function statusLabel(status) {
  return statusLabels[status] || 'Chưa cập nhật'
}

function formatDate(value) {
  if (!value) return 'Chưa có ngày'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa có ngày'
  return date.toLocaleDateString('vi-VN')
}

function getDisplayJobTitle(job) {
  const title = String(job.title || '').trim()
  const company = String(job.company || '').trim()
  const duplicateSuffix = ` - ${company}`
  return company && title.endsWith(duplicateSuffix)
    ? title.slice(0, -duplicateSuffix.length).trim()
    : title
}

function getApplicationProgress(status) {
  if (status === 'withdrawn') return 0
  if (status === 'submitted' || status === 'reviewing' || status === 'shortlisted') return 1
  if (status === 'interviewing') return 2
  return 3
}

function StatItem({ title, value, detail }) {
  return (
    <div className="job-list-stat">
      <p>{title}</p>
      <strong>{value}</strong>
      <span>{detail}</span>
    </div>
  )
}

function FilterDropdown({ label, value, options, onChange }) {
  const [isOpen, setIsOpen] = useState(false)
  const rootRef = useRef(null)
  const selectedOption = options.find((option) => option.value === value) || options[0]

  useEffect(() => {
    if (!isOpen) return undefined

    const closeOnOutsideClick = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('mousedown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen])

  return (
    <div className={`job-list-filter${isOpen ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="job-list-filter-trigger"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span className="job-list-filter-label">{label}</span>
        <span className="job-list-filter-value">{selectedOption.label}</span>
        <span className="material-symbols-outlined" aria-hidden="true">{isOpen ? 'expand_less' : 'expand_more'}</span>
      </button>
      {isOpen && (
        <div className="job-list-filter-menu">
          {options.map((option) => (
            <button
              type="button"
              className={`job-list-filter-option${option.value === value ? ' is-selected' : ''}`}
              aria-pressed={option.value === value}
              key={option.value}
              onClick={() => {
                onChange(option.value)
                setIsOpen(false)
              }}
            >
              <span>{option.label}</span>
              {option.value === value && <span className="material-symbols-outlined" aria-hidden="true">check</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function ProgressTimeline({ status, appliedAt }) {
  const progress = getApplicationProgress(status)
  const stages = [
    { key: 'submitted', label: 'Đã nộp', detail: formatDate(appliedAt) },
    { key: 'reviewing', label: 'Đang xử lý', detail: progress > 1 ? 'Nhà tuyển dụng xem xét' : 'Chờ phản hồi' },
    { key: 'interviewing', label: 'Phỏng vấn', detail: progress > 2 ? 'Đã cập nhật lịch' : 'Chưa diễn ra' },
    {
      key: 'result',
      label: status === 'withdrawn' ? 'Đã rút' : 'Kết quả',
      detail: status === 'hired'
        ? 'Được nhận'
        : status === 'rejected'
          ? 'Chưa phù hợp'
          : status === 'withdrawn'
            ? 'Đã rút khỏi quy trình'
            : 'Chưa có',
    },
  ]

  return (
    <div className={`job-list-progress${status === 'rejected' ? ' is-rejected' : ''}${status === 'withdrawn' ? ' is-withdrawn' : ''}`} aria-label={`Tiến trình: ${statusLabel(status)}`}>
      <div className="job-list-progress-stages">
        {stages.map((stage, index) => {
          const isComplete = index < progress || (index === 0 && progress === 0 && status !== 'submitted')
          const isCurrent = index === progress && status !== 'hired' && status !== 'rejected' && status !== 'withdrawn'
          const isOutcome = index === 3 && (status === 'hired' || status === 'rejected' || status === 'withdrawn')
          return (
            <div className={`job-list-progress-stage${isComplete ? ' is-complete' : ''}${isCurrent ? ' is-current' : ''}${isOutcome ? ' is-outcome' : ''}${status === 'withdrawn' ? ' is-withdrawn' : ''}`} key={stage.key}>
              <span className="job-list-progress-stage-heading">
                <span className="job-list-progress-marker" aria-hidden="true">
                  {isComplete
                    ? <span className="material-symbols-outlined">check</span>
                    : isOutcome && status === 'withdrawn'
                      ? <span className="material-symbols-outlined">close</span>
                      : null}
                </span>
                <strong title={stage.label}>{stage.label}</strong>
                {index < stages.length - 1 && <span className="job-list-progress-line" aria-hidden="true" />}
              </span>
              <span className="job-list-progress-detail" title={stage.detail}>{stage.detail}</span>
            </div>
          )
        })}
      </div>
      <div className={`job-list-progress-status job-list-progress-status--${status || 'unknown'}`}>
        <span className="job-list-progress-status-badge">
          <span className="job-list-progress-status-dot" aria-hidden="true" />
          <strong>{status === 'submitted' ? 'Chờ duyệt' : statusLabel(status)}</strong>
        </span>
        <small>
          {status === 'submitted'
            ? 'Đang chờ nhà tuyển dụng phản hồi'
            : status === 'withdrawn'
              ? 'Bạn đã rút hồ sơ ứng tuyển'
              : 'Trạng thái hồ sơ hiện tại'}
        </small>
      </div>
    </div>
  )
}

function AppliedJobCard({ job, onWithdraw, isWithdrawing }) {
  const [showProgress, setShowProgress] = useState(true)

  return (
    <article className="job-list-card">
      <div className="job-list-card-heading">
        <UserAvatar src={job.avatar} name={job.company} className="job-list-company-logo" textClassName="text-sm" />
        <div className="job-list-card-title">
          <Link to={`/job-detail/${job.id}`} className="job-list-title-link">{getDisplayJobTitle(job)}</Link>
          <p>{job.company}<span aria-hidden="true"> · </span>{job.location}</p>
          <div className="job-list-tags">
            {job.level && <span className="job-list-tag job-list-tag--level">{job.level}</span>}
            {job.workMode && <span className="job-list-tag job-list-tag--type">{job.workMode}</span>}
            {job.salary && <span className="job-list-tag job-list-tag--salary">{job.salary}</span>}
          </div>
          <p className="job-list-applied-meta">
            Đã nộp: {formatDate(job.appliedAt)}
          </p>
        </div>
      </div>

      {showProgress && <ProgressTimeline status={job.rawStatus} appliedAt={job.appliedAt} />}

      <div className="job-list-card-footer">
        <div className="job-list-summary">
          <strong>Tóm tắt công việc</strong>
          <p>{job.summary}</p>
        </div>
        <div className="job-list-actions">
          <Link to={`/job-detail/${job.id}`} className="job-list-action job-list-action--primary">
            Xem chi tiết công việc
            <span className="material-symbols-outlined" aria-hidden="true">open_in_new</span>
          </Link>
          <button type="button" className="job-list-action" onClick={() => setShowProgress((visible) => !visible)}>
            {showProgress ? 'Ẩn tiến trình' : 'Tiến trình chi tiết'}
          </button>
          {withdrawableStatuses.has(job.rawStatus) && (
            <button type="button" className="job-list-withdraw" onClick={() => onWithdraw(job)} disabled={isWithdrawing}>
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
              {isWithdrawing ? 'Đang rút...' : 'Rút đơn'}
            </button>
          )}
        </div>
      </div>
    </article>
  )
}

export default function JobList() {
  const [darkMode, setDarkMode] = useDashboardTheme()
  const [status, setStatus] = useState('all')
  const [keyword, setKeyword] = useState('')
  const [timeRange, setTimeRange] = useState('30')
  const [salaryRange, setSalaryRange] = useState('all')
  const [jobs, setJobs] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [withdrawingId, setWithdrawingId] = useState('')

  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const limit = size === 'all' ? 20 : size
  const [revision, setRevision] = useState(0)
  const [pagination, setPagination] = useState({ total: 0, total_pages: 1 })
  const [stats, setStats] = useState({ total: 0, pending: 0, accepted: 0, interviews: 0 })

  useEffect(() => {
    let active = true
    setIsLoading(true)
    setError('')
    const timer = window.setTimeout(async () => {
      try {
        const result = await loadAppliedJobs({
          page, limit, withPagination: true, noCache: true, keyword,
          status: status === 'all' ? undefined : status,
          days: timeRange === 'all' ? undefined : timeRange,
          salary: salaryRange === 'all' ? undefined : salaryRange,
        })
        if (!active) return
        if (page > Math.max(1, result.pagination.total_pages)) {
          setPage(Math.max(1, result.pagination.total_pages))
          return
        }
        setStats(result.stats)
        setPagination(result.pagination)
        setJobs(result.jobs)
      } catch (loadError) {
        if (!active) return
        setJobs([])
        setError(loadError.message || 'Không thể tải danh sách ứng tuyển.')
      } finally {
        if (active) setIsLoading(false)
      }
    }, keyword.trim() ? 250 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [page, limit, status, keyword, timeRange, salaryRange, revision])

  const more = useScrollList({ enabled:size === 'all' && !isLoading && !error, rows:jobs, pagination,
    scope:JSON.stringify([status,keyword,timeRange,salaryRange,revision]), loadPage:async next =>
      (await loadAppliedJobs({ page:next, limit, withPagination:true, noCache:true, keyword, status:status === 'all' ? undefined : status,
        days:timeRange === 'all' ? undefined : timeRange, salary:salaryRange === 'all' ? undefined : salaryRange })).jobs })

  const handleWithdraw = async (job) => {
    setWithdrawingId(job.id)
    setError('')
    try {
      await withdrawAppliedJob(job.id)
      setRevision(value => value + 1)
    } catch (withdrawError) {
      setError(withdrawError.message || 'Không thể rút hồ sơ.')
    } finally {
      setWithdrawingId('')
    }
  }

  const resetFilters = () => {
    setPage(1)
    setStatus('all')
    setKeyword('')
    setTimeRange('30')
    setSalaryRange('all')
  }

  return (
    <div className={`candidate-dashboard-shell candidate-dashboard-page job-list-page${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <DashboardSidebar activeKey="applied-jobs" />
      <main className="candidate-dashboard-main">
        <CandidateDashboardHeader title="Việc đã ứng tuyển" subtitle="Theo dõi tiến độ, phản hồi và lịch trình phỏng vấn" darkMode={darkMode} onToggleTheme={() => setDarkMode((current) => !current)} />

        <div className="job-list-content">
          <section className="job-list-stats" aria-label="Thống kê hồ sơ ứng tuyển">
            <StatItem title="Tổng đơn ứng tuyển" value={stats.total} detail="Tất cả đơn đã gửi" />
            <StatItem title="Đang xử lý" value={stats.pending} detail="Nhà tuyển dụng đang xét duyệt" />
            <StatItem title="Được nhận" value={stats.accepted} detail="Lời mời nhận việc" />
            <StatItem title="Lịch phỏng vấn" value={stats.interviews} detail="Đang chờ lịch hẹn" />
          </section>

          <section className="job-list-controls" aria-label="Tìm và lọc hồ sơ ứng tuyển">
            <div className="job-list-controls-row">
              <label className="job-list-search">
                <span className="material-symbols-outlined" aria-hidden="true">search</span>
                <span className="sr-only">Tìm hồ sơ ứng tuyển</span>
                <input maxLength={160} value={keyword} onChange={(event) => { setKeyword(event.target.value); setPage(1) }} placeholder="Tìm vị trí, công ty, kỹ năng..." />
              </label>
              <div className="job-list-filter-row">
                <FilterDropdown label="Trạng thái:" value={status} options={statusOptions} onChange={value => { setStatus(value); setPage(1) }} />
                <FilterDropdown label="Thời gian:" value={timeRange} options={timeOptions} onChange={value => { setTimeRange(value); setPage(1) }} />
                <FilterDropdown label="Mức lương:" value={salaryRange} options={salaryOptions} onChange={value => { setSalaryRange(value); setPage(1) }} />
              </div>
            </div>
            <div className="job-list-filter-meta">
              <span className="job-list-result-count">{isLoading ? 'Đang tải...' : `${pagination.total} đơn ứng tuyển`}</span>
              {(status !== 'all' || timeRange !== '30' || salaryRange !== 'all' || keyword) && (
                <button className="job-list-reset" type="button" onClick={resetFilters}>Đặt lại bộ lọc</button>
              )}
            </div>
          </section>

          {error && <div className="job-list-error" role="alert">{error} <button onClick={() => setRevision(value => value + 1)}>Tải lại</button></div>}

          <section className="job-list-results" aria-label="Danh sách việc đã ứng tuyển" aria-busy={isLoading}>
            {isLoading ? (
              <div className="job-list-empty" role="status">Đang tải danh sách ứng tuyển...</div>
            ) : jobs.length ? (
              more.rows.map((job) => (
                <AppliedJobCard key={job.applicationId || job.id} job={job} onWithdraw={handleWithdraw} isWithdrawing={withdrawingId === job.id} />
              ))
            ) : error ? null : (
              <div className="job-list-empty">
                <span className="material-symbols-outlined" aria-hidden="true">work_history</span>
                <strong>{stats.total ? 'Không có hồ sơ phù hợp bộ lọc' : 'Bạn chưa ứng tuyển công việc nào'}</strong>
                <p>{stats.total ? 'Thử thay đổi từ khóa hoặc bộ lọc để xem thêm kết quả.' : 'Các công việc bạn đã ứng tuyển sẽ xuất hiện tại đây.'}</p>
                {stats.total ? (
                  <button type="button" className="job-list-action" onClick={resetFilters}>Xóa bộ lọc</button>
                ) : (
                  <Link className="job-list-action job-list-action--primary" to="/search-jobs">Khám phá việc làm</Link>
                )}
              </div>
            )}
          </section>

          <ListSizeControl value={size} more={more} sizes={[10,15,20]} unit="đơn" onChange={v=>{setSize(v);setPage(1)}} />
          {size !== 'all' && !error && pagination.total_pages > 1 && <JobPagination page={page} totalPages={pagination.total_pages} isBusy={isLoading} onPageChange={setPage} label="Phân trang đơn ứng tuyển" />}
          <aside className="job-list-guidance" aria-labelledby="job-list-guidance-title">
            <span className="material-symbols-outlined" aria-hidden="true">lightbulb</span>
            <div>
              <h2 id="job-list-guidance-title">Tiến trình ứng tuyển</h2>
              <p>Nhà tuyển dụng thường phản hồi trong vòng 3-7 ngày làm việc. Bạn sẽ nhận được thông báo qua email và mục Thông báo khi có cập nhật mới.</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
