import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import Toast from '../../components/Toast.jsx'
import AdminTable from '../../components/admin/AdminTable.jsx'
import ListSizeControl from '../../components/ListSizeControl.jsx'
import useScrollList from '../../hooks/useScrollList.js'
import AdminModal from '../../components/admin/AdminModal.jsx'
import { loadEmployerReceivedApplications, reviewEmployerApplications } from '../../data/apiClient.js'
import { toSafeResourceUrl } from '../../utils/safeUrl.js'
import './employer-received-profiles.css'

const statuses = {
  '': 'Tất cả trạng thái',
  submitted: 'Mới nhận',
  reviewing: 'Đang xem xét',
  shortlisted: 'Tiềm năng',
  interviewing: 'Phỏng vấn',
  hired: 'Đã nhận',
  ended: 'Đã rút / Từ chối',
  rejected: 'Từ chối',
  withdrawn: 'Đã rút',
}
const statusesInTabs = ['', 'submitted', 'reviewing', 'interviewing', 'ended']
const levels = { intern: 'Thực tập sinh', fresher: 'Fresher', junior: 'Junior', middle: 'Middle', senior: 'Senior', lead: 'Lead', manager: 'Quản lý' }
const cards = [
  ['total', 'Tổng hồ sơ đã nhận', 'description', 'Tất cả ứng viên'],
  ['submitted', 'Mới nhận', 'mail', 'Chờ xử lý'],
  ['reviewing', 'Đang xem xét', 'manage_search', 'Đang đánh giá'],
  ['interviewing', 'Phỏng vấn', 'event_available', 'Hồ sơ ở bước phỏng vấn'],
]
const emptyPagination = { page: 1, total: 0, total_pages: 1 }
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })

function Icon({ name }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{name}</span>
}

function formatDate(value) {
  const date = new Date(value || NaN)
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date)
}

function candidatePath(application) {
  return `/employer-received-cv/${encodeURIComponent(application.applicationId)}`
}

function exportRows(records) {
  return records.map((row) => ({
    'Ứng viên': row.name,
    Email: row.email,
    'Điện thoại': row.phone,
    'Trạng thái': statuses[row.status] || row.statusLabel,
    'Vị trí': row.jobTitle,
    'Cấp bậc': row.jobLevel,
    'Hình thức': row.jobType,
    'Địa điểm': row.jobLocation,
    'Ngày nộp': formatDate(row.appliedAt),
  }))
}

export default function EmployerReceivedProfiles() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const jobId = params.get('job_id') || ''
  const [status, setStatus] = useState('')
  const [level, setLevel] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(10)
  const limit = size === 'all' ? 15 : size
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [preview, setPreview] = useState(null)
  const [toast, setToast] = useState(null)
  const requestKey = JSON.stringify([jobId, status, level, search, page, limit, revision])
  const loading = result?.key !== requestKey
  const error = loading ? '' : result.error
  const { applications = [], jobs = [], stats = {}, pagination = emptyPagination } = result?.data || {}
  const more = useScrollList({ enabled: size === 'all' && !loading && !error, rows: applications, pagination, scope: requestKey,
    loadPage: async next => (await loadEmployerReceivedApplications({ jobId, status, level, keyword: search, page: next, limit })).applications })
  const records = loading || error ? [] : more.rows.map(row => ({ ...row, _id: row.applicationId }))
  const totalPages = Math.max(1, pagination.total_pages)
  const range = pagination.total
    ? `${(pagination.page - 1) * limit + 1}–${Math.min(pagination.page * limit, pagination.total)} / ${pagination.total} hồ sơ`
    : '0 hồ sơ'
  const queryClient = useQueryClient()

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        const data = await loadEmployerReceivedApplications({ jobId, status, level, keyword: search, page, limit })
        if (!active) return
        if (page > Math.max(1, data.pagination.total_pages)) {
          setPage(Math.max(1, data.pagination.total_pages))
          return
        }
        setResult({ key: requestKey, data })
      } catch (error) {
        if (active) setResult({ key: requestKey, error: error.message || 'Không thể tải danh sách hồ sơ.' })
      }
    }, search.trim() ? 300 : 0)
    return () => { active = false; window.clearTimeout(timer) }
  }, [jobId, status, level, search, page, limit, requestKey])

  const changeStatus = (value) => { setStatus(value); setPage(1) }
  const statusCount = (value) => value === 'ended'
    ? (stats.withdrawn || 0) + (stats.rejected || 0)
    : stats[value || 'total'] || 0

  async function reviewBatch(rows) {
    const { updated, skipped, notification_failed } = await reviewEmployerApplications(rows.map(row => row._id))
    if (updated.length) queryClient.invalidateQueries({ queryKey: ['employer', 'overview'] })
    if (notification_failed.length) {
      setToast({ type: 'error', message: `${notification_failed.length} thông báo chưa gửi được. Trạng thái hồ sơ vẫn đã cập nhật.` })
    }
    return rows.map(row => ({
      id: row._id,
      name: row.name,
      success: updated.includes(row._id),
      message: skipped.includes(row._id) ? 'Hồ sơ không còn ở trạng thái Mới nhận.' : 'Không thể cập nhật hồ sơ.',
    }))
  }

  return (
    <div className="erp">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <section className="erp-stats" aria-label="Thống kê hồ sơ">
        {cards.map(([key, title, icon, note]) => (
          <article key={key} className={`erp-stat erp-stat--${key}`}>
            <div className="erp-stat-icon"><Icon name={icon} /></div>
            <div><h2>{title}</h2><strong>{loading || error ? '—' : statusCount(key)}</strong><p>{note}</p></div>
          </article>
        ))}
      </section>

      <section className="erp-panel" aria-label="Danh sách hồ sơ">
        <div className="erp-tabs" role="group" aria-label="Lọc nhanh trạng thái">
          {statusesInTabs.map(value => (
            <button type="button" key={value} aria-pressed={status === value} onClick={() => changeStatus(value)}>
              {value ? statuses[value] : 'Tất cả'} {!loading && !error && `(${statusCount(value)})`}
            </button>
          ))}
        </div>

        <div className="erp-filters">
          <label className="erp-search">
            <Icon name="search" />
            <input type="search" data-admin-search aria-label="Tìm hồ sơ ứng viên" placeholder="Tìm theo tên, email, số điện thoại, vị trí..." maxLength={160}
              value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} />
          </label>
          <select aria-label="Tin tuyển dụng" value={jobId} onChange={event => {
            setParams(current => {
              const next = new URLSearchParams(current)
              if (event.target.value) next.set('job_id', event.target.value)
              else next.delete('job_id')
              return next
            })
            setPage(1)
          }}>
            <option value="">Tất cả vị trí</option>
            {jobId && !jobs.some(job => job._id === jobId) && <option value={jobId}>Vị trí đã chọn</option>}
            {jobs.map(job => <option key={job._id} value={job._id}>{job.title}</option>)}
          </select>
          <select aria-label="Cấp bậc vị trí" value={level} onChange={event => { setLevel(event.target.value); setPage(1) }}>
            <option value="">Tất cả cấp bậc</option>
            {Object.entries(levels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <select aria-label="Trạng thái hồ sơ" value={status} onChange={event => changeStatus(event.target.value)}>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>

        <AdminTable tableId="employer-received-applications" scopeKey={[requestKey,size]} records={records}
          selectionScopeRows={size === 'all' ? records.slice(0, applications.length) : undefined}
          aria-label="Hồ sơ ứng viên" className="erp-table" disabled={loading || Boolean(error)}
          exportRows={exportRows} exportFormats={['xlsx', 'csv']}
          onExportError={err => setToast({ type: 'error', message: err.message || 'Không thể xuất dữ liệu.' })}
          onView={row => navigate(candidatePath(row))}
          bulkActions={[{
            key: 'review', label: 'Chuyển sang Đang xem xét', icon: 'checklist',
            eligible: row => row.status === 'submitted',
            selectionLabel: (count, total) => {
              if (!total) return
              return count ? `Chuyển ${count} hồ sơ sang Đang xem xét` : 'Không có hồ sơ mới được chọn'
            },
            confirmationText: (count, total) => `Chuyển ${count} hồ sơ “Mới nhận” sang “Đang xem xét” và thông báo cho ứng viên?` +
              (total > count ? ` ${total - count} hồ sơ còn lại sẽ giữ nguyên trạng thái.` : ''),
          }]}
          runBatch={reviewBatch}
          onBulkComplete={() => setRevision(value => value + 1)}>
          <thead><tr>
            <th scope="col">Ứng viên</th><th scope="col">Trạng thái</th><th scope="col">Vị trí ứng tuyển</th>
            <th scope="col">Ngày nộp</th><th scope="col">CV ứng tuyển</th><th scope="col">Thao tác</th>
          </tr></thead>
          <tbody>
            {records.length ? records.map(row => {
              const cvUrl = toSafeResourceUrl(row.cvUrl)
              const avatar = toSafeResourceUrl(row.avatar)
              return (
                <tr key={row._id}>
                  <td>
                    <div className="erp-person">
                      <div className={`erp-avatar ${row.tone}`} aria-hidden="true">
                        {avatar ? <img src={avatar} alt="" loading="lazy" onError={event => { event.currentTarget.hidden = true }} /> : null}
                        {row.initials}
                      </div>
                      <div><strong>{row.name}</strong><small>{[row.email, row.phone].filter(Boolean).join(' · ') || 'Chưa có thông tin liên hệ'}</small></div>
                    </div>
                  </td>
                  <td><span className={`erp-status erp-status--${row.status}`}>{statuses[row.status] || row.statusLabel}</span></td>
                  <td><strong>{row.jobTitle}</strong><div className="erp-tags">{[row.jobLevel, row.jobType, row.jobLocation].filter(Boolean).map((tag, index) => <span key={index}>{tag}</span>)}</div></td>
                  <td><strong>{formatDate(row.appliedAt)}</strong><small>{row.appliedTimeLabel}</small></td>
                  <td>{cvUrl ? <button type="button" className="erp-button erp-cv" onClick={() => setPreview({ ...row, url: cvUrl })}><Icon name="picture_as_pdf" /> Xem CV</button> : <span className="erp-muted">Chưa có CV</span>}</td>
                  <td><Link className="erp-button erp-view" to={candidatePath(row)}><Icon name="visibility" /> Xem chi tiết</Link></td>
                </tr>
              )
            }) : (
              <tr><td className="erp-empty" colSpan={6}>
                {loading ? <p role="status">Đang tải danh sách hồ sơ...</p> : error
                  ? <p role="alert">{error} <button type="button" className="erp-retry" onClick={() => setRevision(value => value + 1)}>Thử lại</button></p>
                  : <p>Chưa có hồ sơ phù hợp</p>}
              </td></tr>
            )}
          </tbody>
        </AdminTable>

        <div className="erp-footer">
          <span aria-live="polite">{!loading && !error ? size === 'all' ? `Đã tải ${records.length} / ${pagination.total} hồ sơ` : range : '—'}</span>
          <nav aria-label="Phân trang hồ sơ">
            {size !== 'all' && <><button type="button" className="erp-button" disabled={loading || Boolean(error) || page <= 1} onClick={() => setPage(page - 1)}>Trước</button>
            <span aria-current="page">{page} / {totalPages}</span>
            <button type="button" className="erp-button" disabled={loading || Boolean(error) || page >= totalPages} onClick={() => setPage(page + 1)}>Sau</button></>}
            <ListSizeControl value={size} sizes={[10,15]} unit="hồ sơ" more={more} onChange={value => { setSize(value); setPage(1) }} />
          </nav>
        </div>
      </section>

      <AdminModal open={Boolean(preview)} onClose={() => setPreview(null)} title={`CV ứng tuyển · ${preview?.name || ''}`} size="lg">
        {preview && <>
          <a href={preview.url} target="_blank" rel="noreferrer" className="erp-button erp-view"><Icon name="open_in_new" /> Mở CV ở tab mới</a>
          <iframe className="erp-cv-frame" title={`CV của ${preview.name}`} src={preview.url} sandbox="allow-same-origin allow-downloads" />
        </>}
      </AdminModal>
    </div>
  )
}
