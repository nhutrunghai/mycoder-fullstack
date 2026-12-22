import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getUserNotificationUnreadCount, subscribeUnreadNotificationCount } from '../api/notificationService.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import UserAvatar from './UserAvatar.jsx'
import MycoderBrand from './MycoderBrand.jsx'
import '../pages/dashboard.css'

const candidateSections = [
  {
    items: [
      { key: 'dashboard', icon: 'dashboard', label: 'Tổng quan', to: '/dashboard' },
      { key: 'switch-role', icon: 'swap_horiz', label: 'Sang nhà tuyển dụng', to: '/employer-dashboard' },
    ],
  },
  {
    title: 'Quản lý tìm việc',
    items: [
      { key: 'uploaded-cvs', icon: 'description', label: 'CV đã tải lên', to: '/uploaded-cvs' },
      { key: 'applied-jobs', icon: 'assignment_turned_in', label: 'Việc đã ứng tuyển', to: '/jobs' },
      { key: 'wallet', icon: 'account_balance_wallet', label: 'Ví & nạp tiền', to: '/wallet/top-up' },
    ],
  },
  {
    title: 'Giao tiếp',
    items: [
      { key: 'notifications', icon: 'notifications_none', label: 'Thông báo', to: '/notifications', badge: '', badgeTone: 'sky' },
    ],
  },
]

const employerSections = [
  {
    items: [
      { key: 'dashboard', icon: 'dashboard', label: 'Tổng quan', to: '/employer-dashboard' },
      { key: 'switch-role', icon: 'swap_horiz', label: 'Sang ứng viên', to: '/dashboard' },
    ],
  },
  {
    title: 'Hồ sơ nhà tuyển dụng',
    items: [
      { key: 'company', icon: 'domain', label: 'Hồ sơ công ty', to: '/employer/company' },
    ],
  },
  {
    title: 'Quản lý tuyển dụng',
    items: [
      { key: 'job-list', icon: 'checklist', label: 'Tin tuyển dụng', to: '/employer-job-list' },
      { key: 'post-job', icon: 'add', label: 'Đăng tin mới', to: '/employer-post-job' },
      { key: 'job-promotions', icon: 'rocket_launch', label: 'Quảng cáo', to: '/employer-job-promotions' },
    ],
  },
  {
    title: 'Quản lý ứng viên',
    items: [
      { key: 'received-cv', icon: 'description', label: 'Hồ sơ đã nhận', to: '/employer-received-cv' },
      { key: 'wallet', icon: 'account_balance_wallet', label: 'Ví & nạp tiền', to: '/employer-wallet' },
    ],
  },
  {
    title: 'Giao tiếp',
    items: [
      { key: 'notifications', icon: 'notifications_none', label: 'Thông báo', to: '/employer-notifications', badge: '', badgeTone: 'sky' },
    ],
  },
]

const activeKeyAliases = {
  jobs: 'job-list',
  'employer-dashboard': 'dashboard',
  'employer-notifications': 'notifications',
  'employer-job-promotions': 'job-promotions',
}

const roleSwitchToastByPath = {
  '/employer-dashboard': { type: 'success', message: 'Đã chuyển sang chế độ nhà tuyển dụng.' },
  '/dashboard': { type: 'success', message: 'Đã chuyển sang chế độ người dùng.' },
}

function RoleSwitchOverlay({ message }) {
  return (
    <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px]">
      <div className="flex min-w-[240px] flex-col items-center rounded-lg border border-white/20 bg-white px-8 py-7 text-center shadow-2xl">
        <div className="mb-4 h-10 w-10 animate-spin rounded-full border-2 border-blue-100 border-t-blue-600" />
        <p className="text-sm font-bold text-slate-900">Đang chuyển chế độ</p>
        <p className="mt-1 text-xs font-medium text-slate-500">{message}</p>
      </div>
    </div>
  )
}

function Brand({ isEmployerDashboard, onClick }) {
  return (
    <Link
      to={isEmployerDashboard ? '/employer-dashboard' : '/dashboard'}
      onClick={onClick}
      className="flex min-w-0 items-center gap-2.5 no-underline"
    >
      <MycoderBrand className="candidate-dashboard-brand" />
    </Link>
  )
}

function SidebarSections({ sections, normalizedActiveKey, onNavigateClose, onRoleSwitch, collapsed = false }) {
  return (
    <>
      {sections.map((section) => (
        <div key={section.title || 'main'} className="candidate-dashboard-nav__group">
          {section.title ? (
            <p className="candidate-dashboard-nav__title">
              {section.title}
            </p>
          ) : null}
          <div className="space-y-0.5">
            {section.items.map((item) => {
              const isActive = normalizedActiveKey === item.key
              const isRoleSwitch = item.key === 'switch-role'
              const candidateClass = isActive
                ? 'candidate-dashboard-nav__item candidate-dashboard-nav__item--active'
                : isRoleSwitch
                  ? 'candidate-dashboard-nav__item candidate-dashboard-nav__item--switch'
                  : 'candidate-dashboard-nav__item'

              return (
                <Link
                  key={item.key}
                  to={item.to}
                  onClick={(event) => {
                    if (isRoleSwitch) {
                      event.preventDefault()
                      onRoleSwitch?.(item)
                      return
                    }
                    onNavigateClose?.()
                  }}
                  state={
                    isRoleSwitch && item.to === '/employer-dashboard'
                      ? { toast: { type: 'success', message: 'Đã chuyển sang chế độ nhà tuyển dụng.' } }
                      : isRoleSwitch && item.to === '/dashboard'
                        ? { toast: { type: 'success', message: 'Đã chuyển sang chế độ người dùng.' } }
                        : undefined
                  }
                  aria-current={isActive ? 'page' : undefined}
                  aria-label={collapsed ? item.label : undefined}
                  title={collapsed ? item.label : undefined}
                  className={`${candidateClass}${collapsed ? ' candidate-dashboard-nav__item--collapsed' : ''}`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="material-symbols-outlined shrink-0" aria-hidden="true">{item.icon}</span>
                    <span className="candidate-dashboard-nav__label min-w-0 truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className="candidate-dashboard-nav__badge">
                      {item.badge}
                    </span>
                  ) : null}
                </Link>
              )
            })}
          </div>
        </div>
      ))}
    </>
  )
}

function DashboardHomeLink({ collapsed = false }) {
  return (
    <Link
      to="/"
      className={`candidate-dashboard-home${collapsed ? ' candidate-dashboard-home--collapsed' : ''}`}
      aria-label={collapsed ? 'Về trang chủ' : undefined}
      title="Về trang chủ"
    >
      <span className="material-symbols-outlined" aria-hidden="true">home</span>
      <span className="candidate-dashboard-nav__label">Trang chủ</span>
    </Link>
  )
}

export default function DashboardSidebar({ activeKey, collapsed = false, onToggleCollapse, badges }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { profile } = useCurrentUser()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [roleSwitchLoading, setRoleSwitchLoading] = useState(null)

  const isEmployerDashboard =
    pathname.startsWith('/employer-dashboard') ||
    pathname.startsWith('/employer-') ||
    pathname.startsWith('/employer/')
  const baseSections = isEmployerDashboard ? employerSections : candidateSections
  const normalizedActiveKey = activeKeyAliases[activeKey] || activeKey
  const displayName = profile?.fullName || profile?.username || 'Tài khoản'

  const handleRoleSwitch = (item) => {
    const toast = roleSwitchToastByPath[item.to]
    setMobileOpen(false)
    setRoleSwitchLoading(item.to === '/employer-dashboard' ? 'Vui lòng chờ trong giây lát...' : 'Đang quay về dashboard người dùng...')

    window.setTimeout(() => {
      navigate(item.to, { state: { toast } })
    }, 750)
  }

  useEffect(() => {
    let active = true

    getUserNotificationUnreadCount()
      .then((count) => {
        if (active) setUnreadCount(count)
      })
      .catch(() => {
        if (active) setUnreadCount(0)
      })

    const unsubscribe = subscribeUnreadNotificationCount((count) => {
      setUnreadCount(count)
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  const sections = useMemo(
    () =>
      baseSections.map((section) => ({
        ...section,
        items: section.items.map((item) =>
          item.key === 'notifications'
            ? { ...item, badge: unreadCount > 0 ? String(unreadCount) : '' }
            : badges?.[item.key] ? { ...item, badge: badges[item.key] } : item
        ),
      })),
    [baseSections, unreadCount, badges]
  )

  const renderNavigation = (isCollapsed = false) => (
    <nav className="candidate-dashboard-nav flex-1 overflow-y-auto">
      <SidebarSections
        sections={sections}
        normalizedActiveKey={normalizedActiveKey}
        onNavigateClose={() => setMobileOpen(false)}
        onRoleSwitch={handleRoleSwitch}
        collapsed={isCollapsed}
      />
    </nav>
  )

  return (
    <>
      <div className="candidate-dashboard-mobile-bar flex items-center justify-between gap-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-3">
          <button type="button" onClick={() => setMobileOpen(true)} className="candidate-dashboard-mobile-button" aria-label="Mở menu">
            <span className="material-symbols-outlined text-[21px]" aria-hidden="true">menu</span>
          </button>
          <Brand isEmployerDashboard={isEmployerDashboard} />
        </div>
        <UserAvatar src={profile?.avatar} name={displayName} className="h-8 w-8" textClassName="text-[10px]" />
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <button
            type="button"
            className="candidate-dashboard-sidebar-overlay absolute inset-0 border-0"
            onClick={() => setMobileOpen(false)}
            aria-label="Đóng menu"
          />
          <aside className="candidate-dashboard-sidebar-drawer">
            <div className="candidate-dashboard-sidebar__brand flex items-center justify-between gap-3">
              <Brand isEmployerDashboard={isEmployerDashboard} onClick={() => setMobileOpen(false)} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="candidate-dashboard-mobile-button"
                aria-label="Đóng menu"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </button>
            </div>
            {renderNavigation()}
            <DashboardHomeLink />
          </aside>
        </div>
      ) : null}

      <aside
        id="candidate-dashboard-sidebar"
        className={`candidate-dashboard-sidebar candidate-dashboard-sidebar--desktop fixed left-0 top-0 z-50 hidden h-screen flex-col lg:flex${collapsed ? ' candidate-dashboard-sidebar--collapsed' : ''}`}
      >
        <div className="candidate-dashboard-sidebar__brand flex items-center justify-between">
              {!collapsed && <Brand isEmployerDashboard={isEmployerDashboard} />}
              {onToggleCollapse ? (
                <button
                  type="button"
                  className="candidate-dashboard-brand-toggle"
                  onClick={onToggleCollapse}
                  aria-label={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                  aria-expanded={!collapsed}
                  aria-controls="candidate-dashboard-sidebar"
                  title={collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
                >
                  <span className="material-symbols-outlined" aria-hidden="true">
                    {collapsed ? 'chevron_right' : 'chevron_left'}
                  </span>
                </button>
              ) : null}
        </div>
        {renderNavigation(collapsed)}
        <DashboardHomeLink collapsed={collapsed} />
      </aside>
      {roleSwitchLoading ? <RoleSwitchOverlay message={roleSwitchLoading} /> : null}
    </>
  )
}
