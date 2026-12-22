import { useEffect, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Toast from '../../components/Toast.jsx'
import UserAvatar from '../../components/UserAvatar.jsx'
import useEmployerOverview from '../../hooks/useEmployerOverview.js'
import { companyProgress } from '../../utils/companyProgress.js'
import { profileText } from '../../utils/profileText.js'
import './employer-overview.css'

const statuses = {
  submitted: 'Hồ sơ mới', reviewing: 'Đang xem xét', shortlisted: 'Tiềm năng',
  interviewing: 'Đang phỏng vấn', hired: 'Đã tuyển', rejected: 'Từ chối', withdrawn: 'Đã rút',
}

function Icon({ name }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{name}</span>
}

function More({ children, ...props }) {
  return <Link className="eo-more" {...props}>{children}<Icon name="arrow_forward" /></Link>
}

function CompanyStrip({ company }) {
  const { company_name: name, logo, description, website, address, verified } = company
  return (
    <section className="eo-panel eo-company">
      <UserAvatar key={logo} src={logo} name={name} className="eo-logo" imageClassName="object-contain" />
      <div className="eo-identity">
        <div><h2><Link to="/employer/company">{name}</Link></h2>
          {verified && <span className="eo-chip eo-positive"><Icon name="verified" />Đã xác minh</span>}
        </div>
        {(company.industry || description) && <p title={profileText(description)}>{profileText(company.industry || description)}</p>}
      </div>
      <div className="eo-meta">
        {address && <span title={address}><Icon name="location_on" /><span>{address}</span></span>}
        {website && <span title={website}><Icon name="language" /><span>{website.replace(/^https?:\/\/(www\.)?/i, '').split('/')[0]}</span></span>}
      </div>
      {verified && <div className="eo-controls">
        <Link className="eo-button" to="/employer-job-list"><Icon name="description" />Quản lý tin tuyển dụng</Link>
        <Link className="eo-button eo-primary" to="/employer-post-job"><Icon name="add" />Đăng tin mới</Link>
      </div>}
    </section>
  )
}

function Metrics({ stats }) {
  const metrics = [
    ['Tin đang tuyển', stats.openJobs, `${stats.openJobs} tin đang mở`, <span className="eo-chip">{stats.openJobs ? 'Đang hoạt động' : 'Chưa có tin'}</span>],
    ['Hồ sơ ứng viên mới', stats.newApplications, 'Chưa xử lý trong 30 ngày', <span className="eo-chip eo-positive">{stats.newApplications} hồ sơ</span>],
    ['Hồ sơ đang phỏng vấn', stats.interviewing, 'Ứng viên trong vòng phỏng vấn', <Icon name="schedule" />],
    ['Tổng tin tuyển dụng', stats.totalJobs, 'Tất cả tin tuyển dụng', <Icon name="business_center" />],
  ]
  return <div className="eo-metrics">{metrics.map(([title, value, caption, marker]) => (
    <section className="eo-panel" key={title}>
      <div className="eo-line"><h3>{title}</h3>{marker}</div>
      <strong>{value}</strong><p>{caption}</p>
    </section>
  ))}</div>
}

function OpenJobs({ jobs, stats }) {
  return <section className="eo-panel">
    <div className="eo-line"><h2>Tin tuyển dụng đang mở ({stats.openJobs} tin)</h2>
      <More to="/employer-job-list">Xem tất cả tin ({stats.totalJobs})</More></div>
    {!jobs.length && <p className="eo-empty">Chưa có tin đang mở. <More to="/employer-post-job">Đăng tin mới</More></p>}
    {jobs.map(job => (
      <div className="eo-job" key={job._id}>
        <div><h3>{job.title}</h3><small>{[job.location, job.type].filter(Boolean).join(' • ')}</small></div>
        <span className={job.total ? 'eo-chip' : ''}>{job.total} hồ sơ</span>
        <span>{job.interviewing} phỏng vấn</span>
        {job.total ? <More to={`/employer-received-cv?job_id=${job._id}`}>Xem hồ sơ</More>
          : <More to={`/employer-job-list?keyword=${encodeURIComponent(job.title)}`} state={{ focusJobId: job._id }}>Quản lý tin</More>}
      </div>
    ))}
  </section>
}

function Activities({ recentActivities, stats }) {
  return <section className="eo-panel eo-activity">
    <h2>Hoạt động &amp; Hồ sơ ứng viên gần đây</h2>
    <div className="eo-line"><h3>Hoạt động gần đây</h3>
      <More to="/employer-received-cv">Xem tất cả hồ sơ ({stats.totalApplications})</More></div>
    {!recentActivities.length && <p className="eo-empty">Chưa nhận được hồ sơ ứng tuyển.</p>}
    {recentActivities.map(item => (
      <div key={item.id} className="eo-event">
        <span className="eo-initial">{item.candidateName[0]}</span>
        <div>{item.title} <span className={`eo-chip eo-${item.status}`}>{statuses[item.status] || item.status}</span></div>
        <small>{item.time}</small>
        {item.status !== 'withdrawn' && <Link className="eo-button" to={`/employer-received-cv/${item.id}`}>Xem hồ sơ</Link>}
      </div>
    ))}
  </section>
}

function Shortcuts({ stats, balance }) {
  const links = [
    ['add', 'Đăng tin tuyển dụng mới', 'Đăng tin tìm nhân tài IT', '/employer-post-job'],
    ['inbox', `Xem hồ sơ đã nhận (${stats.totalApplications})`, 'Xét duyệt hồ sơ ứng viên', '/employer-received-cv'],
    ['campaign', 'Quảng cáo tin tuyển dụng', 'Tiếp cận thêm ứng viên', '/employer-job-promotions'],
    ['credit_card', `Nạp tiền vào ví${balance ? ` (${balance})` : ''}`, 'Ngân sách & thanh toán', '/employer-wallet'],
  ]
  return <section className="eo-panel">
    <h2>Lối tắt xử lý nhanh</h2>
    <div className="eo-shortcuts">{links.map(([icon, label, hint, to], i) => (
      <Link className={`eo-button${i === 0 ? ' eo-primary' : ''}`} key={to} to={to}>
        <Icon name={icon} /><div>{label}<small>{hint}</small></div>
      </Link>
    ))}</div>
  </section>
}

function ProfileSummary({ company, stats }) {
  const { percent: completeness } = companyProgress(company)
  return <section className="eo-panel eo-summary">
    <h2>Thông tin hồ sơ công ty</h2>
    <p>Trạng thái doanh nghiệp</p>
    <div className="eo-positive"><Icon name="check_circle" />Đã xác minh</div>
    <div><Icon name="domain" />Hồ sơ công ty<strong>{completeness}% Hoàn thiện</strong></div>
    <div><Icon name="business_center" />Tin đang mở<strong>{stats.openJobs} vị trí</strong></div>
    <More to="/employer/company?edit=1">Chỉnh sửa hồ sơ công ty</More>
  </section>
}

export default function EmployerOverviewDashboard() {
  const { query, balance } = useEmployerOverview()
  const { data, error, refetch } = query
  const location = useLocation()
  const navigate = useNavigate()
  const [toast, setToast] = useState(location.state?.toast)
  useEffect(() => {
    if (location.state?.toast) navigate(location.pathname, { replace: true, state: null })
  }, [location, navigate])

  if (error) return <div className="eo" role="alert">{error.message}<button className="eo-button" onClick={() => refetch()}>Thử lại</button></div>
  if (!data) return <div className="eo" role="status">Đang tải tổng quan…</div>
  if (data.needsCompanyProfile) return <Navigate replace to="/employer/company-registration" state={{ toast }} />
  return <div className="eo">
    <Toast toast={toast} onClose={() => setToast(null)} />
    <CompanyStrip company={data.company} />
    {data.needsAdminApproval ? <section className="eo-panel">
      <h2>Hồ sơ công ty đang chờ xác minh</h2>
      <p>Bạn có thể đăng tin và quản lý ứng viên sau khi hồ sơ được duyệt.</p>
      <More to="/employer/company">Xem hồ sơ công ty</More>
    </section> : <>
      <Metrics stats={data.stats} />
      <div className="eo-columns">
        <div><OpenJobs {...data} /><Activities {...data} /></div>
        <aside>
          <Shortcuts stats={data.stats} balance={balance} />
          <ProfileSummary {...data} />
          <section className="eo-panel eo-note"><h2>Ghi chú &amp; Hướng dẫn</h2>
            <p><Icon name="lightbulb" />Mẹo tuyển dụng: Hãy phản hồi hồ sơ trong 48 giờ đầu để ứng viên sớm biết bước tiếp theo.</p>
          </section>
        </aside>
      </div>
    </>}
  </div>
}
