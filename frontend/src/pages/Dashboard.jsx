import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import DashboardSidebar from '../components/DashboardSidebar.jsx'
import Toast from '../components/Toast.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { getWallet } from '../api/walletService.js'
import { loadCandidateDashboardSnapshot, loadUserUploadedCvs } from '../data/apiClient.js'
import { queryKeys } from '../lib/queryKeys.js'

const fallbackDashboard = {
  activities: [],
}

function formatWalletBalance(balance) {
  return Number(balance || 0).toLocaleString('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  })
}

function getActivityIcon(item = {}) {
  const title = String(item.title || '').toLowerCase()
  if (title.includes('phỏng vấn')) return 'event'
  if (title.includes('nhận') || title.includes('phù hợp')) return 'check_circle'
  if (title.includes('từ chối')) return 'cancel'
  if (title.includes('xem xét')) return 'visibility'
  return 'send'
}

function DashboardKpi({ icon, label, value, meta }) {
  return (
    <article className="candidate-dashboard-panel candidate-dashboard-kpi">
      <div className="candidate-dashboard-kpi__top">
        <div className="candidate-dashboard-kpi__icon" aria-hidden="true">
          <span className="material-symbols-outlined">{icon}</span>
        </div>
        <p className="candidate-dashboard-kpi__label">{label}</p>
      </div>
      <p className="candidate-dashboard-kpi__value">{value}</p>
      <p className="candidate-dashboard-kpi__meta">{meta}</p>
    </article>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const location = useLocation()
  const { profile } = useCurrentUser()
  const [toast, setToast] = useState(location.state?.toast ?? null)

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

  const summary = candidateDashboardQuery.data?.summary || {}
  const activities = candidateDashboardQuery.data?.recentActivities || fallbackDashboard.activities
  const totalApplied = Number(summary.totalApplied || 0)
  const hired = Number(summary.hired || 0)
  const pending = Number(summary.pending || 0)
  const cvCount = cvsQuery.data?.length || 0
  const displayName = profile?.fullName || profile?.username || 'Tài khoản người dùng'
  const displayHandle = profile?.username ? `@${profile.username}` : '@mycoder-user'
  const dashboardError = candidateDashboardQuery.error || walletQuery.error

  const profileCompletion = useMemo(() => {
    const checks = [
      Boolean(profile?.fullName || profile?.username),
      Boolean(profile?.email),
      Boolean(profile?.phone),
      cvCount > 0,
    ]
    return Math.round((checks.filter(Boolean).length / checks.length) * 100)
  }, [cvCount, profile])

  useEffect(() => {
    if (!location.state?.toast) return

    const { toast: _toast, ...nextState } = location.state
    navigate(location.pathname, {
      replace: true,
      state: Object.keys(nextState).length ? nextState : null,
    })
  }, [location.pathname, location.state, navigate])

  return (
    <div className="candidate-dashboard-shell">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <DashboardSidebar activeKey="dashboard" />

      <main className="candidate-dashboard-main">
        <header className="candidate-dashboard-header">
          <div className="candidate-dashboard-header__crumb">
            MYCODER <span aria-hidden="true">/</span> <strong>Tổng quan</strong>
          </div>

          <div className="candidate-dashboard-header__actions">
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
          <section className="candidate-dashboard-heading">
            <div>
              <p className="candidate-dashboard-heading__eyebrow">Bảng điều khiển ứng viên</p>
              <h1>Chào mừng trở lại, {displayName}</h1>
              <p className="candidate-dashboard-heading__description">
                Theo dõi hồ sơ, đơn ứng tuyển và những cập nhật mới nhất trong hành trình tìm việc của bạn.
              </p>
            </div>
            <Link to="/search-jobs" className="candidate-dashboard-heading__primary">
              <span className="material-symbols-outlined" aria-hidden="true">search</span>
              Tìm việc phù hợp
            </Link>
          </section>

          {dashboardError ? (
            <div className="candidate-dashboard-error" role="alert">
              {dashboardError.message || 'Không thể tải toàn bộ dữ liệu tổng quan.'}
            </div>
          ) : null}

          <section className="candidate-dashboard-kpis" aria-label="Tổng quan chỉ số">
            <DashboardKpi
              icon="description"
              label="Tổng đơn ứng tuyển"
              value={candidateDashboardQuery.isLoading ? '—' : totalApplied}
              meta="Tất cả đơn đã gửi"
            />
            <DashboardKpi
              icon="pending_actions"
              label="Đang xử lý"
              value={candidateDashboardQuery.isLoading ? '—' : pending}
              meta="Đang chờ nhà tuyển dụng"
            />
            <DashboardKpi
              icon="check_circle"
              label="Đã được nhận"
              value={candidateDashboardQuery.isLoading ? '—' : hired}
              meta="Kết quả tích cực"
            />
            <DashboardKpi
              icon="account_balance_wallet"
              label="Số dư ví"
              value={walletQuery.isLoading ? '—' : formatWalletBalance(walletQuery.data?.balance)}
              meta="Sẵn sàng cho các dịch vụ"
            />
          </section>

          <section className="candidate-dashboard-grid">
            <article className="candidate-dashboard-panel">
              <div className="candidate-dashboard-panel__header">
                <div>
                  <h2 className="candidate-dashboard-panel__title">Hoạt động gần đây</h2>
                  <p className="candidate-dashboard-panel__hint">Những thay đổi mới nhất trong đơn ứng tuyển</p>
                </div>
                <Link to="/jobs" className="candidate-dashboard-panel__link">Xem tất cả</Link>
              </div>

              {candidateDashboardQuery.isLoading ? (
                <div className="candidate-dashboard-loading">Đang tải hoạt động...</div>
              ) : activities.length ? (
                <div className="candidate-dashboard-activity-list">
                  {activities.map((item, index) => (
                    <article className="candidate-dashboard-activity-row" key={`${item.title}-${index}`}>
                      <span className="candidate-dashboard-activity-row__marker" aria-hidden="true">
                        <span className="material-symbols-outlined">{getActivityIcon(item)}</span>
                      </span>
                      <p className="candidate-dashboard-activity-row__title">{item.title}</p>
                      <time className={`candidate-dashboard-activity-row__time ${item.tone || ''}`}>{item.time}</time>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="candidate-dashboard-empty">
                  <span className="candidate-dashboard-empty__icon" aria-hidden="true">
                    <span className="material-symbols-outlined">inbox</span>
                  </span>
                  <h3>Chưa có hoạt động gần đây</h3>
                  <p>Bắt đầu ứng tuyển để theo dõi tiến trình hồ sơ của bạn tại đây.</p>
                </div>
              )}
            </article>

            <article className="candidate-dashboard-panel">
              <div className="candidate-dashboard-panel__header">
                <div>
                  <h2 className="candidate-dashboard-panel__title">Hồ sơ của bạn</h2>
                  <p className="candidate-dashboard-panel__hint">Trạng thái sẵn sàng ứng tuyển</p>
                </div>
                <Link to="/user/profile" className="candidate-dashboard-panel__link">Chỉnh sửa</Link>
              </div>

              <div className="candidate-dashboard-profile">
                <div className="candidate-dashboard-profile__identity">
                  <UserAvatar src={profile?.avatar} name={displayName} className="h-11 w-11" textClassName="text-sm" />
                  <div className="min-w-0">
                    <p className="candidate-dashboard-profile__name">{displayName}</p>
                    <p className="candidate-dashboard-profile__handle">{displayHandle}</p>
                  </div>
                </div>

                <div className="candidate-dashboard-profile__progress">
                  <div className="candidate-dashboard-profile__progress-head">
                    <span>Mức độ hoàn thiện</span>
                    <strong>{profileCompletion}%</strong>
                  </div>
                  <div className="candidate-dashboard-profile__progress-track" aria-label={`Hồ sơ hoàn thiện ${profileCompletion}%`}>
                    <div className="candidate-dashboard-profile__progress-value" style={{ width: `${profileCompletion}%` }} />
                  </div>
                </div>

                <div className="candidate-dashboard-profile__facts">
                  <div className="candidate-dashboard-profile__fact">
                    <span>Email</span>
                    <strong>{profile?.email || 'Chưa cập nhật'}</strong>
                  </div>
                  <div className="candidate-dashboard-profile__fact">
                    <span>CV đã tải lên</span>
                    <strong>{cvsQuery.isLoading ? 'Đang tải...' : `${cvCount} CV`}</strong>
                  </div>
                  <div className="candidate-dashboard-profile__fact">
                    <span>Trạng thái</span>
                    <strong>{cvCount > 0 ? 'Sẵn sàng ứng tuyển' : 'Cần bổ sung CV'}</strong>
                  </div>
                </div>

                <div className="candidate-dashboard-actions">
                  <Link to="/uploaded-cvs" className="candidate-dashboard-action candidate-dashboard-action--primary">
                    <span>Quản lý CV</span>
                    <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                  </Link>
                  <Link to="/jobs" className="candidate-dashboard-action">
                    <span>Theo dõi đơn ứng tuyển</span>
                    <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                  </Link>
                </div>
              </div>
            </article>
          </section>
        </div>
      </main>
    </div>
  )
}
