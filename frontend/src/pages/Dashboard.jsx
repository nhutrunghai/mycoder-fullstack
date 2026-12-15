import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import DashboardSidebar from '../components/DashboardSidebar.jsx'
import Toast from '../components/Toast.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { getWallet } from '../api/walletService.js'
import { getUserSetting } from '../api/userService.js'
import { loadCandidateDashboardSnapshot, loadFavoriteJobs, loadUserUploadedCvs } from '../data/apiClient.js'
import { queryKeys } from '../lib/queryKeys.js'
import { toSafeResourceUrl } from '../utils/safeUrl.js'

const DASHBOARD_THEME_STORAGE_KEY = 'mycoder-dashboard-theme'
const ACTIVITY_TABS = [
  { id: 'all', label: 'Tất cả hoạt động' },
  { id: 'pending', label: 'Đang chờ phản hồi' },
  { id: 'interviews', label: 'Lịch hẹn' },
  { id: 'saved', label: 'Đã lưu' },
]

function formatWalletBalance(balance) {
  return Number(balance || 0).toLocaleString('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  })
}

function statusLabel(status) {
  return ({
    submitted: 'Chờ phản hồi',
    reviewing: 'Đang xem xét',
    shortlisted: 'Phù hợp',
    interviewing: 'Phỏng vấn',
    hired: 'Được nhận',
    rejected: 'Từ chối',
    withdrawn: 'Đã rút',
  })[status] || 'Đã ứng tuyển'
}

function statusTone(status) {
  if (status === 'hired' || status === 'shortlisted') return 'is-positive'
  if (status === 'rejected') return 'is-negative'
  if (status === 'submitted') return 'is-waiting'
  return 'is-progress'
}

function formatShortDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('vi-VN')
}

export default function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const { profile } = useCurrentUser()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [toast, setToast] = useState(location.state?.toast ?? null)
  const [activeTab, setActiveTab] = useState('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [darkMode, setDarkMode] = useState(() => {
    if (typeof window === 'undefined') return false

    try {
      return window.localStorage.getItem(DASHBOARD_THEME_STORAGE_KEY) === 'dark'
    } catch {
      return false
    }
  })

  const candidateDashboardQuery = useQuery({
    queryKey: queryKeys.dashboard.candidate,
    queryFn: loadCandidateDashboardSnapshot,
  })

  const walletQuery = useQuery({
    queryKey: queryKeys.wallet.details,
    queryFn: getWallet,
  })

  const cvsQuery = useQuery({
    queryKey: ['user-resumes', 'dashboard'],
    queryFn: () => loadUserUploadedCvs({ redirectOnUnauthorized: false }),
    enabled: Boolean(profile),
  })
  const userSettingQuery = useQuery({
    queryKey: ['user-setting', 'dashboard'],
    queryFn: () => getUserSetting({ force: true }),
    enabled: Boolean(profile),
  })
  const favoritesQuery = useQuery({
    queryKey: ['user-favorite-jobs', 'dashboard'],
    queryFn: loadFavoriteJobs,
    enabled: activeTab === 'saved',
  })

  const summary = candidateDashboardQuery.data?.summary || {}
  const pipeline = summary.pipeline || {}
  const applications = useMemo(
    () => candidateDashboardQuery.data?.recentApplications || [],
    [candidateDashboardQuery.data?.recentApplications]
  )
  const cvs = cvsQuery.data || []
  const cvCount = cvs.length
  const defaultCv = cvs.find((cv) => cv.isDefault) || cvs[0]
  const userSetting = userSettingQuery.data
  const displayName = profile?.fullName || profile?.username || 'Tài khoản người dùng'
  const displayHandle = profile?.username ? `@${profile.username}` : '@mycoder-user'
  const defaultCvUrl = toSafeResourceUrl(defaultCv?.cvUrl)
  const walletBalanceLabel = walletQuery.isLoading ? '...' : formatWalletBalance(walletQuery.data?.balance)
  const tabJobs = useMemo(() => {
    if (activeTab === 'saved') return favoritesQuery.data || []
    if (activeTab === 'pending') return applications.filter((job) => ['submitted', 'reviewing', 'shortlisted'].includes(job.rawStatus))
    if (activeTab === 'interviews') return applications.filter((job) => job.rawStatus === 'interviewing')
    return applications
  }, [activeTab, applications, favoritesQuery.data])
  const profileCompletion = useMemo(() => {
    if (userSettingQuery.isLoading || userSettingQuery.isError) return null

    const checks = [
      Boolean(profile?.fullName || profile?.username),
      Boolean(userSetting?.email && userSetting?.is_verified),
      Boolean(userSetting?.phone),
      cvCount > 0,
    ]
    return Math.round((checks.filter(Boolean).length / checks.length) * 100)
  }, [cvCount, profile, userSetting, userSettingQuery.isError, userSettingQuery.isLoading])

  useEffect(() => {
    if (!location.state?.toast) return

    const { toast: _toast, ...nextState } = location.state
    navigate(location.pathname, {
      replace: true,
      state: Object.keys(nextState).length ? nextState : null,
    })
  }, [location.pathname, location.state, navigate])

  useEffect(() => {
    try {
      window.localStorage.setItem(DASHBOARD_THEME_STORAGE_KEY, darkMode ? 'dark' : 'light')
    } catch {
      // Ignore storage failures and keep the theme usable for the current session.
    }
  }, [darkMode])

  return (
    <div className={`candidate-dashboard-shell${sidebarCollapsed ? ' candidate-dashboard-shell--sidebar-collapsed' : ''}${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <Toast toast={toast} onClose={() => setToast(null)} />
      <DashboardSidebar
        activeKey="dashboard"
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((current) => !current)}
      />

      <main className="candidate-dashboard-main">
        <header className="candidate-dashboard-header">
          <div className="candidate-dashboard-header__leading">
            <UserAvatar src={profile?.avatar} name={displayName} className="candidate-dashboard-greeting__avatar" textClassName="text-xs" />
            <div className="candidate-dashboard-greeting">
              <p>Chào {displayName}</p>
              <span>Hồ sơ của bạn đã hoàn thành {profileCompletion ?? '—'}% · Sẵn sàng đón nhận cơ hội IT mới</span>
            </div>
          </div>

          <div className="candidate-dashboard-header__actions">
            <form
              className="candidate-dashboard-search"
              role="search"
              onSubmit={(event) => {
                event.preventDefault()
                const query = searchQuery.trim()
                navigate(`/search-jobs${query ? `?q=${encodeURIComponent(query)}` : ''}`)
              }}
            >
              <span className="material-symbols-outlined" aria-hidden="true">search</span>
              <input
                aria-label="Tìm vị trí, kỹ năng hoặc công nghệ"
                placeholder="Nhập vị trí, kỹ năng, công nghệ muốn tìm..."
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
            </form>
            <Link
              to="/wallet/top-up"
              className="candidate-dashboard-header__wallet"
              aria-label={`Số dư ví: ${walletBalanceLabel}`}
              title="Mở ví và nạp tiền"
            >
              <span className="material-symbols-outlined" aria-hidden="true">account_balance_wallet</span>
              <span className="candidate-dashboard-header__wallet-copy">
                <span className="candidate-dashboard-header__wallet-label">Ví</span>
                <strong>{walletBalanceLabel}</strong>
              </span>
            </Link>
            <button
              type="button"
              className="candidate-dashboard-header__icon-button candidate-dashboard-header__theme-toggle"
              onClick={() => setDarkMode((current) => !current)}
              aria-label={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              aria-pressed={darkMode}
              title={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
            >
              <span className="material-symbols-outlined" aria-hidden="true">
                {darkMode ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
            <button
              type="button"
              className="candidate-dashboard-header__icon-button"
              aria-label="Mở thông báo"
              onClick={() => navigate('/notifications')}
            >
              <span className="material-symbols-outlined" aria-hidden="true">notifications_none</span>
            </button>
            <div className="candidate-dashboard-header__divider" aria-hidden="true" />
            <Link to="/user/profile" className="candidate-dashboard-header__profile">
              <UserAvatar src={profile?.avatar} name={displayName} className="h-8 w-8" textClassName="text-[10px]" />
              <span className="candidate-dashboard-header__profile-name">{displayName}</span>
            </Link>
          </div>
        </header>

        <div className="candidate-dashboard-content">
          <section className="candidate-dashboard-pipeline candidate-dashboard-panel" aria-labelledby="candidate-pipeline-title">
            <div className="candidate-dashboard-pipeline__heading">
              <h1 id="candidate-pipeline-title">Lộ trình ứng tuyển của bạn</h1>
            </div>
            <div className="candidate-dashboard-stages">
              {[
                { key: 'submitted', label: 'Đơn đã nộp', detail: 'Tất cả đơn đã gửi', value: pipeline.submitted || 0 },
                { key: 'reviewing', label: 'Đang xử lý', detail: 'Nhà tuyển dụng đang xem', value: pipeline.reviewing || 0 },
                { key: 'interviewing', label: 'Lịch phỏng vấn', detail: 'Đang chờ lịch mới', value: pipeline.interviewing || 0 },
                { key: 'hired', label: 'Được nhận', detail: 'Lời mời nhận việc', value: pipeline.hired || 0 },
              ].map((stage, index) => (
                <div className="candidate-dashboard-stage-wrap" key={stage.key}>
                  <div className={`candidate-dashboard-stage candidate-dashboard-stage--${stage.key}`}>
                    <p>{stage.label}<span>{candidateDashboardQuery.isLoading ? '—' : stage.value}</span></p>
                    <small>{stage.detail}</small>
                  </div>
                  {index < 3 ? <span className="material-symbols-outlined candidate-dashboard-stage-arrow" aria-hidden="true">east</span> : null}
                </div>
              ))}
            </div>
          </section>

          <section className="candidate-dashboard-workspace">
            <div className="candidate-dashboard-workspace__main">
              <h2>Bàn làm việc &amp; Hoạt động</h2>
              <article className="candidate-dashboard-panel candidate-dashboard-activity-panel">
                <div className="candidate-dashboard-activity-toolbar">
                  <div className="candidate-dashboard-tabs" role="group" aria-label="Lọc hoạt động">
                    {ACTIVITY_TABS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        aria-pressed={activeTab === tab.id}
                        className={activeTab === tab.id ? 'is-active' : ''}
                        onClick={() => setActiveTab(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <div className="candidate-dashboard-activity-actions">
                    <Link to="/uploaded-cvs" className="candidate-dashboard-button candidate-dashboard-button--secondary">
                      <span className="material-symbols-outlined" aria-hidden="true">add</span>
                      Tải CV lên
                    </Link>
                    <Link to="/search-jobs" className="candidate-dashboard-button candidate-dashboard-button--primary">
                      <span className="material-symbols-outlined" aria-hidden="true">search</span>
                      Tìm việc làm IT
                    </Link>
                  </div>
                </div>

                {(activeTab === 'saved' ? favoritesQuery.isLoading : candidateDashboardQuery.isLoading) ? (
                  <div className="candidate-dashboard-workspace-loading" role="status">Đang tải dữ liệu...</div>
                ) : tabJobs.length ? (
                  <div className="candidate-dashboard-application-list">
                    {tabJobs.map((job) => (
                      <Link className="candidate-dashboard-application" to={`/job-detail/${job.id}`} key={job.id}>
                        <UserAvatar src={job.avatar} name={job.company} className="candidate-dashboard-application__logo" textClassName="text-xs" />
                        <span className="candidate-dashboard-application__copy">
                          <strong>{job.title}</strong>
                          <span>{job.company}{job.appliedAt ? ` · Ứng tuyển ${formatShortDate(job.appliedAt)}` : ''}</span>
                        </span>
                        {activeTab === 'saved' ? (
                          <span className="candidate-dashboard-status is-saved">Đã lưu</span>
                        ) : (
                          <span className={`candidate-dashboard-status ${statusTone(job.rawStatus)}`}>{statusLabel(job.rawStatus)}</span>
                        )}
                      </Link>
                    ))}
                    {activeTab !== 'saved' ? <Link to="/jobs" className="candidate-dashboard-view-all">Xem tất cả hồ sơ ứng tuyển</Link> : null}
                  </div>
                ) : (
                  <div className="candidate-dashboard-empty candidate-dashboard-empty--illustrated">
                    <img src="/images/dashboard-application-pipeline.webp" alt="" />
                    <h3>{activeTab === 'saved' ? 'Chưa có việc làm đã lưu' : 'Bắt đầu hành trình tìm việc IT tại MYCODER'}</h3>
                    <p>
                      {activeTab === 'interviews'
                        ? 'Các hồ sơ ở bước phỏng vấn sẽ xuất hiện tại đây.'
                        : activeTab === 'pending'
                          ? 'Chưa có hồ sơ nào đang chờ phản hồi từ nhà tuyển dụng.'
                          : activeTab === 'saved'
                            ? 'Lưu những vị trí phù hợp để xem lại tại đây.'
                            : 'Hiện bạn chưa nộp đơn ứng tuyển nào. Hãy tìm kiếm cơ hội phù hợp để theo dõi tiến trình tại đây.'}
                    </p>
                  </div>
                )}
                {activeTab === 'saved' && favoritesQuery.error ? (
                  <p className="candidate-dashboard-inline-error" role="alert">Không tải được danh sách việc đã lưu. Vui lòng thử lại sau.</p>
                ) : null}
              </article>
            </div>

            <aside className="candidate-dashboard-workspace__aside" aria-labelledby="candidate-assets-heading">
              <h2 id="candidate-assets-heading">Hồ sơ &amp; Tài sản ứng tuyển</h2>
              <article className="candidate-dashboard-panel candidate-dashboard-asset-card candidate-dashboard-profile-card">
                <div className="candidate-dashboard-asset-card__heading">
                  <h3>Hồ sơ ứng viên</h3>
                  <Link to="/user/profile/edit">Chỉnh sửa</Link>
                </div>
                <div className="candidate-dashboard-profile-summary">
                  <UserAvatar src={profile?.avatar} name={displayName} className="candidate-dashboard-profile-summary__avatar" textClassName="text-sm" />
                  <div className="candidate-dashboard-profile-summary__identity">
                    <strong>{displayName}</strong>
                    <span>{userSetting?.phone || userSetting?.email || displayHandle}</span>
                    <span className={`candidate-dashboard-readiness ${cvCount ? 'is-ready' : 'is-incomplete'}`}>
                      <span aria-hidden="true" />{cvCount ? 'Sẵn sàng ứng tuyển' : 'Cần bổ sung CV'}
                    </span>
                  </div>
                  <div
                    className="candidate-dashboard-completion"
                    role="progressbar"
                    aria-label="Mức độ hoàn thiện hồ sơ"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={profileCompletion ?? 0}
                    style={{ '--completion': `${profileCompletion ?? 0}%` }}
                  >
                    <span>{profileCompletion ?? '—'}%<small>Hoàn thiện</small></span>
                  </div>
                </div>
                <ul className="candidate-dashboard-checklist">
                  <li className={profile?.fullName || profile?.username ? 'is-complete' : 'is-missing'}>
                    <span className="material-symbols-outlined" aria-hidden="true">{profile?.fullName || profile?.username ? 'check' : 'warning'}</span>
                    {profile?.fullName || profile?.username ? 'Đã cập nhật họ tên' : 'Chưa cập nhật họ tên'}
                    {!(profile?.fullName || profile?.username) ? <Link to="/user/profile/edit">Cập nhật</Link> : null}
                  </li>
                  <li className={userSetting?.email && userSetting?.is_verified ? 'is-complete' : 'is-missing'}>
                    <span className="material-symbols-outlined" aria-hidden="true">
                      {userSettingQuery.isLoading ? 'hourglass_top' : userSetting?.email && userSetting?.is_verified ? 'check' : 'warning'}
                    </span>
                    {userSettingQuery.isLoading
                      ? 'Đang kiểm tra email'
                      : userSettingQuery.isError
                        ? 'Không tải được trạng thái email'
                        : !userSetting?.email
                          ? 'Chưa có email'
                          : userSetting.is_verified
                            ? 'Email đã xác minh'
                            : 'Email chưa xác minh'}
                    {userSettingQuery.isError ? (
                      <button type="button" onClick={() => userSettingQuery.refetch()}>Thử lại</button>
                    ) : !userSetting?.is_verified ? (
                      <Link to="/user/settings">{userSetting?.email ? 'Xác minh' : 'Cài đặt'}</Link>
                    ) : null}
                  </li>
                  <li className={cvCount ? 'is-complete' : 'is-missing'}>
                    <span className="material-symbols-outlined" aria-hidden="true">{cvCount ? 'check' : 'warning'}</span>
                    {cvCount ? 'Đã tải lên CV' : 'Chưa có CV'}
                    {!cvCount ? <Link to="/uploaded-cvs">Thêm CV</Link> : null}
                  </li>
                  <li className={userSetting?.phone ? 'is-complete' : 'is-missing'}>
                    <span className="material-symbols-outlined" aria-hidden="true">
                      {userSettingQuery.isLoading ? 'hourglass_top' : userSetting?.phone ? 'check' : 'warning'}
                    </span>
                    {userSettingQuery.isLoading
                      ? 'Đang kiểm tra số điện thoại'
                      : userSettingQuery.isError
                        ? 'Không tải được số điện thoại'
                        : userSetting?.phone
                          ? 'Đã cập nhật số điện thoại'
                          : 'Chưa cập nhật số điện thoại'}
                    {userSettingQuery.isError ? (
                      <button type="button" onClick={() => userSettingQuery.refetch()}>Thử lại</button>
                    ) : !userSetting?.phone ? (
                      <Link to="/user/settings">Thêm ngay</Link>
                    ) : null}
                  </li>
                </ul>
                <Link to="/user/profile/edit" className="candidate-dashboard-outline-link">Chỉnh sửa hồ sơ cá nhân <span aria-hidden="true">→</span></Link>
              </article>

              <article className="candidate-dashboard-panel candidate-dashboard-asset-card candidate-dashboard-cv-card">
                <div className="candidate-dashboard-asset-card__heading">
                  <h3>Quản lý CV ({cvsQuery.isLoading ? '…' : cvCount})</h3>
                  <Link to="/uploaded-cvs">Quản lý</Link>
                </div>
                {defaultCv ? (
                  <div className="candidate-dashboard-cv-summary">
                    <span className="material-symbols-outlined" aria-hidden="true">picture_as_pdf</span>
                    <span><strong>{defaultCv.title}</strong><small>{defaultCv.isDefault ? 'Mặc định' : 'CV đã tải lên'}{defaultCv.createdAt ? ` · ${formatShortDate(defaultCv.createdAt)}` : ''}</small></span>
                    {defaultCvUrl ? <a href={defaultCvUrl} target="_blank" rel="noreferrer">Xem</a> : null}
                  </div>
                ) : cvsQuery.isLoading ? (
                  <p className="candidate-dashboard-asset-empty">Đang tải danh sách CV…</p>
                ) : (
                  <p className="candidate-dashboard-asset-empty">Bạn chưa tải CV lên.</p>
                )}
                <Link to="/uploaded-cvs" className="candidate-dashboard-outline-link">
                  <span className="material-symbols-outlined" aria-hidden="true">add</span>
                  {cvCount ? 'Tải CV mới' : 'Tải CV lên'}
                </Link>
              </article>

              <article className="candidate-dashboard-panel candidate-dashboard-asset-card candidate-dashboard-wallet-card">
                <div className="candidate-dashboard-wallet-summary">
                  <div><h3>Ví tài khoản</h3><p>Sẵn sàng cho các dịch vụ ứng tuyển</p></div>
                  <strong>{walletBalanceLabel}</strong>
                </div>
                <div className="candidate-dashboard-wallet-actions">
                  <Link to="/wallet/top-up" className="candidate-dashboard-button candidate-dashboard-button--primary">Nạp tiền</Link>
                  <Link to="/wallet/top-up" className="candidate-dashboard-button candidate-dashboard-button--secondary">Lịch sử giao dịch</Link>
                </div>
              </article>
              {candidateDashboardQuery.error ? <p className="candidate-dashboard-inline-error" role="alert">Không tải được lộ trình ứng tuyển.</p> : null}
              {walletQuery.error ? <p className="candidate-dashboard-inline-error" role="alert">Không tải được số dư ví.</p> : null}
            </aside>
          </section>
        </div>
      </main>
    </div>
  )
}
