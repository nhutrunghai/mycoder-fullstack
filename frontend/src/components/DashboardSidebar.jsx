import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { getUserNotificationUnreadCount, subscribeUnreadNotificationCount } from '../api/notificationService.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import UserAvatar from './UserAvatar.jsx'
import '../pages/dashboard.css'

const candidateSections = [
  {
    items: [
      { key: 'home', icon: 'home', label: 'Trang chủ', to: '/' },
      { key: 'dashboard', icon: 'dashboard', label: 'Tổng quan', to: '/dashboard' },
      { key: 'switch-role', icon: 'business_center', label: 'Sang nhà tuyển dụng', to: '/employer-dashboard' },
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
      { key: 'home', icon: 'home', label: 'Trang chủ', to: '/' },
      { key: 'dashboard', icon: 'dashboard', label: 'Dashboard', to: '/employer-dashboard' },
      { key: 'switch-role', icon: 'person', label: 'Sang người dùng', to: '/dashboard' },
    ],
  },
  {
    title: 'Quản lý tuyển dụng',
    items: [
      { key: 'job-list', icon: 'checklist', label: 'Danh sách job', to: '/employer-job-list' },
      { key: 'post-job', icon: 'add', label: 'Đăng tin mới', to: '/employer-post-job' },
      { key: 'job-promotions', icon: 'rocket_launch', label: 'Quảng cáo', to: '/employer-job-promotions' },
    ],
  },
  {
    title: 'Quản lý ứng viên',
    items: [
      { key: 'received-cv', icon: 'description', label: 'Hồ sơ đã nhận', to: '/employer-received-cv' },
      { key: 'wallet', icon: 'account_balance_wallet', label: 'Ví & nạp tiền', to: '/wallet/top-up' },
    ],
  },
  {
    title: 'Giao tiếp',
    items: [
      { key: 'notifications', icon: 'notifications_none', label: 'Thông báo', to: '/employer-notifications', badge: '', badgeTone: 'sky' },
    ],
  },
]

function toneClass(tone) {
  if (tone === 'rose') return 'bg-rose-100 text-rose-500'
  if (tone === 'sky') return 'bg-sky-100 text-sky-500'
  return 'bg-slate-100 text-slate-500'
}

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

function Brand({ isEmployerDashboard, onClick, isCandidate }) {
  return (
    <Link
      to={isEmployerDashboard ? '/employer-dashboard' : '/dashboard'}
      onClick={onClick}
      className={isCandidate ? 'flex min-w-0 items-center gap-2.5 no-underline' : 'flex min-w-0 items-center gap-2.5'}
    >
      <span className={isCandidate ? 'candidate-dashboard-brand-mark' : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600 text-white'} aria-hidden="true">
        <span className={isCandidate ? 'material-symbols-outlined text-[19px]' : 'material-symbols-outlined text-[20px]'}>code</span>
      </span>
      <span className="min-w-0">
        <span className={isCandidate ? 'candidate-dashboard-brand-name block truncate' : 'block truncate text-[15px] font-extrabold tracking-[0.12em] text-blue-600'}>MYCODER</span>
        <span className={isCandidate ? 'candidate-dashboard-brand-type block truncate' : 'block truncate text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400'}>
          {isEmployerDashboard ? 'Tuyển dụng' : 'Ứng viên'}
        </span>
      </span>
    </Link>
  )
}

function SidebarSections({ sections, normalizedActiveKey, onNavigateClose, onRoleSwitch, useDashboardSkin }) {
  return (
    <>
      {sections.map((section) => (
        <div key={section.title || 'main'} className={useDashboardSkin ? 'candidate-dashboard-nav__group' : 'min-w-0'}>
          {section.title ? (
            <p className={useDashboardSkin ? 'candidate-dashboard-nav__title' : 'px-3 pb-2 text-[11px] font-bold uppercase tracking-[0.08em] text-slate-400'}>
              {section.title}
            </p>
          ) : null}
          <div className={useDashboardSkin ? 'space-y-0.5' : 'min-w-0 space-y-1'}>
            {section.items.map((item) => {
              const isActive = normalizedActiveKey === item.key
              const isRoleSwitch = item.key === 'switch-role'
              const candidateClass = isActive
                ? 'candidate-dashboard-nav__item candidate-dashboard-nav__item--active'
                : isRoleSwitch
                  ? 'candidate-dashboard-nav__item candidate-dashboard-nav__item--switch'
                  : 'candidate-dashboard-nav__item'
              const employerClass = isActive
                ? item.key === 'milestone'
                  ? 'bg-emerald-50 font-semibold text-emerald-600'
                  : 'bg-blue-500 font-semibold text-white'
                : isRoleSwitch
                  ? 'bg-emerald-50 font-bold text-emerald-500'
                  : 'font-semibold text-slate-500 hover:bg-slate-50'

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
                  className={useDashboardSkin
                    ? candidateClass
                    : `box-border flex h-10 w-full max-w-full min-w-0 items-center justify-between gap-2 overflow-hidden rounded-lg px-3 text-sm transition-colors ${employerClass}`}
                >
                  <span className="flex min-w-0 flex-1 items-center gap-3">
                    <span className="material-symbols-outlined shrink-0" aria-hidden="true">{item.icon}</span>
                    <span className="min-w-0 truncate">{item.label}</span>
                  </span>
                  {item.badge ? (
                    <span className={useDashboardSkin ? 'candidate-dashboard-nav__badge' : `shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${toneClass(item.badgeTone)}`}>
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

export default function DashboardSidebar({ activeKey }) {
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
  const isCandidate = !isEmployerDashboard
  const useDashboardSkin = isCandidate && activeKey === 'dashboard'
  const baseSections = isEmployerDashboard ? employerSections : candidateSections
  const normalizedActiveKey = activeKeyAliases[activeKey] || activeKey
  const displayName = profile?.fullName || profile?.username || 'Tài khoản'
  const displaySubtext = profile?.username ? `@${profile.username}` : isEmployerDashboard ? 'Nhà tuyển dụng' : 'Ứng viên'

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
            : item
        ),
      })),
    [baseSections, unreadCount]
  )

  const navigation = (
    <nav className={useDashboardSkin ? 'candidate-dashboard-nav flex-1 overflow-y-auto' : 'flex-1 space-y-4 overflow-y-auto'}>
      <SidebarSections
        sections={sections}
        normalizedActiveKey={normalizedActiveKey}
        onNavigateClose={() => setMobileOpen(false)}
        onRoleSwitch={handleRoleSwitch}
        useDashboardSkin={useDashboardSkin}
      />
    </nav>
  )

  const userBlock = (
    <div className={useDashboardSkin ? 'candidate-dashboard-user' : 'mt-4 rounded-2xl border border-slate-100 bg-slate-50 px-3 py-3 shadow-sm'}>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <UserAvatar src={profile?.avatar} name={displayName} className={useDashboardSkin ? 'h-9 w-9' : 'h-11 w-11'} textClassName="text-xs" />
        <div className="min-w-0">
          <p className={useDashboardSkin ? 'candidate-dashboard-user__name' : 'truncate text-sm font-bold text-slate-900'}>{displayName}</p>
          <p className={useDashboardSkin ? 'candidate-dashboard-user__meta' : 'truncate text-xs font-medium text-slate-500'}>{displaySubtext}</p>
        </div>
      </div>
    </div>
  )

  return (
    <>
      <div className={useDashboardSkin ? 'candidate-dashboard-mobile-bar flex items-center justify-between gap-3 lg:hidden' : 'sticky top-0 z-50 border-b border-slate-100 bg-white/95 backdrop-blur-md lg:hidden'}>
        {useDashboardSkin ? (
          <>
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" onClick={() => setMobileOpen(true)} className="candidate-dashboard-mobile-button" aria-label="Mở menu">
                <span className="material-symbols-outlined text-[21px]" aria-hidden="true">menu</span>
              </button>
              <Brand isEmployerDashboard={isEmployerDashboard} isCandidate />
            </div>
            <UserAvatar src={profile?.avatar} name={displayName} className="h-8 w-8" textClassName="text-[10px]" />
          </>
        ) : (
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition hover:bg-slate-200"
                aria-label="Mở menu"
              >
                <span className="material-symbols-outlined text-[24px]" aria-hidden="true">menu</span>
              </button>
              <Brand isEmployerDashboard={isEmployerDashboard} />
            </div>
            <div className="flex min-w-0 items-center gap-2 rounded-full bg-slate-50 px-2 py-1">
              <UserAvatar src={profile?.avatar} name={displayName} className="h-8 w-8" textClassName="text-xs" />
              <span className="max-w-[96px] truncate text-xs font-bold text-slate-700">{displayName}</span>
            </div>
          </div>
        )}
      </div>

      {mobileOpen ? (
        <div className="fixed inset-0 z-[100] lg:hidden">
          <button
            type="button"
            className={useDashboardSkin ? 'candidate-dashboard-sidebar-overlay absolute inset-0 border-0' : 'absolute inset-0 border-0 bg-slate-950/45'}
            onClick={() => setMobileOpen(false)}
            aria-label="Đóng menu"
          />
          <aside className={useDashboardSkin ? 'candidate-dashboard-sidebar-drawer' : 'relative flex h-full w-[82vw] max-w-[320px] flex-col border-r border-slate-100 bg-white px-4 py-5 shadow-2xl'}>
            <div className={useDashboardSkin ? 'candidate-dashboard-sidebar__brand flex items-center justify-between gap-3' : 'mb-5 flex items-center justify-between gap-3 px-1'}>
              <Brand isEmployerDashboard={isEmployerDashboard} onClick={() => setMobileOpen(false)} isCandidate={useDashboardSkin} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className={useDashboardSkin ? 'candidate-dashboard-mobile-button' : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:bg-slate-200'}
                aria-label="Đóng menu"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
              </button>
            </div>
            {navigation}
            {userBlock}
          </aside>
        </div>
      ) : null}

      <aside className={useDashboardSkin
        ? 'candidate-dashboard-sidebar candidate-dashboard-sidebar--desktop fixed left-0 top-0 z-50 hidden h-screen flex-col lg:flex'
        : 'fixed left-0 top-0 z-50 hidden h-screen w-64 flex-col border-r border-slate-100 bg-white px-4 py-6 lg:flex'}>
        {useDashboardSkin ? (
          <>
            <div className="candidate-dashboard-sidebar__brand flex items-center">
              <Brand isEmployerDashboard={isEmployerDashboard} isCandidate />
            </div>
            {navigation}
            {userBlock}
          </>
        ) : (
          <>
            <div className="mb-6 px-2">
              <Brand isEmployerDashboard={isEmployerDashboard} />
            </div>
            {navigation}
            {userBlock}
          </>
        )}
      </aside>
      {roleSwitchLoading ? <RoleSwitchOverlay message={roleSwitchLoading} /> : null}
    </>
  )
}
