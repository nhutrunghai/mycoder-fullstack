import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { adminLogout, getAdminDashboardSummary } from '../api/adminService.js'
import { queryKeys } from '../lib/queryKeys.js'
import DashboardFunctionSearch from './DashboardFunctionSearch.jsx'
import MycoderBrand from './MycoderBrand.jsx'
import './admin-layout.css'

const navGroups = [
  {
    title: 'Quản trị cốt lõi',
    items: [
      { key: 'dashboard', label: 'Tổng quan', to: '/admin/dashboard', icon: 'grid_view', keywords: 'dashboard thống kê' },
      { key: 'users', label: 'Người dùng', to: '/admin/users', icon: 'group', keywords: 'user tài khoản ứng viên' },
      { key: 'companies', label: 'Doanh nghiệp', to: '/admin/companies', icon: 'apartment', keywords: 'công ty nhà tuyển dụng duyệt' },
      { key: 'jobs', label: 'Tin tuyển dụng', to: '/admin/jobs', icon: 'work', keywords: 'job việc làm' },
      { key: 'job-categories', label: 'Danh mục việc làm', to: '/admin/job-categories', icon: 'category' },
    ],
  },
  {
    title: 'Dịch vụ & Tài chính',
    items: [
      { key: 'job-promotions', label: 'Quảng cáo tuyển dụng', to: '/admin/job-promotions', icon: 'star_outline', keywords: 'promo quảng bá' },
      { key: 'job-promotion-plans', label: 'Gói quảng cáo', to: '/admin/job-promotion-plans', icon: 'deployed_code', keywords: 'gói dịch vụ promo' },
      { key: 'wallet-transactions', label: 'Giao dịch & Ví (SePay)', to: '/admin/wallet-transactions', icon: 'credit_card', keywords: 'thanh toán nạp tiền' },
    ],
  },
  {
    title: 'Cấu hình & Hệ thống',
    items: [
      { key: 'sepay-config', label: 'Cấu hình SePay', to: '/admin/sepay-config', icon: 'sync_alt', keywords: 'cài đặt thanh toán webhook' },
      { key: 'rag-chat-config', label: 'Cấu hình RAG Chat', to: '/admin/rag-chat-config', icon: 'chat_bubble_outline', keywords: 'chatbot AI cài đặt' },
      { key: 'policy-documents', label: 'Tài liệu chính sách', to: '/admin/policy-documents', icon: 'library_books', keywords: 'PDF tài liệu chatbot' },
      { key: 'audit-logs', label: 'Nhật ký vận hành', to: '/admin/audit-logs', icon: 'format_list_bulleted', keywords: 'nhật ký admin audit log lịch sử' },
    ],
  },
]

const allNavItems = navGroups.flatMap((group) => group.items.map((item) => ({ ...item, description: group.title })))
const formatCount = new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 })
const sidebarStorageKey = 'mycoder-admin-sidebar-collapsed'

export default function AdminLayout({ title, subtitle, actions, children }) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try { return window.localStorage.getItem(sidebarStorageKey) === 'true' } catch { return false }
  })
  const toggleLabel = collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'
  const activeItem = allNavItems.find((item) => pathname === item.to || pathname.startsWith(`${item.to}/`)) || allNavItems[0]
  const { data: summary } = useQuery({
    queryKey: queryKeys.dashboard.admin.summary,
    queryFn: getAdminDashboardSummary,
    staleTime: 60_000,
  })
  const counts = { users: summary?.total_users, companies: summary?.unverified_companies, jobs: summary?.total_jobs }

  useEffect(() => {
    if (!mobileNavOpen) return
    const closeOnEscape = (event) => { if (event.key === 'Escape') setMobileNavOpen(false) }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [mobileNavOpen])

  const handleLogout = async () => {
    try {
      await adminLogout()
    } finally {
      navigate('/admin/login', { replace: true })
    }
  }

  const toggleSidebar = () => {
    const next = !collapsed
    setCollapsed(next)
    try { window.localStorage.setItem(sidebarStorageKey, String(next)) } catch { /* Storage is optional. */ }
  }

  return (
    <div className="admin-shell min-h-screen bg-[#f4f6f5] text-slate-900" data-sidebar-collapsed={collapsed}>
      {mobileNavOpen ? (
        <button
          type="button"
          aria-label="Đóng menu quản trị"
          onClick={() => setMobileNavOpen(false)}
          className="fixed inset-0 z-40 bg-[#172126]/45 lg:hidden"
        />
      ) : null}

      <aside
        id="admin-sidebar"
        className={`admin-sidebar fixed left-0 top-0 z-50 flex flex-col transition-transform duration-200 motion-reduce:transition-none lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        } ${mobileNavOpen ? 'visible' : 'invisible lg:visible'}`}
      >
        <div className="admin-sidebar__brand">
          <Link to="/admin/dashboard" onClick={() => setMobileNavOpen(false)}>
            <MycoderBrand />
          </Link>
          <button type="button" className="admin-sidebar__toggle" onClick={toggleSidebar}
            aria-label={toggleLabel} title={toggleLabel} aria-expanded={!collapsed} aria-controls="admin-sidebar-links">
            <span className="material-symbols-outlined" aria-hidden="true">{collapsed ? 'chevron_right' : 'chevron_left'}</span>
          </button>
        </div>

        <div id="admin-sidebar-links" className="admin-sidebar__links custom-scrollbar">
          {navGroups.map((group) => (
              <nav className="admin-sidebar__group" key={group.title} aria-label={group.title}>
                <p>{group.title}</p>
                {group.items.map((item) => {
                  const isActive = activeItem.key === item.key
                  const count = counts[item.key]
                  const pending = item.key === 'companies'
                  return (
                    <Link
                      key={item.key}
                      to={item.to}
                      onClick={() => setMobileNavOpen(false)}
                      aria-current={isActive ? 'page' : undefined}
                      title={collapsed ? item.label : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      className="admin-sidebar__link"
                    >
                      <span className="material-symbols-outlined" aria-hidden="true">{item.icon}</span>
                      <span>{item.label}</span>
                      {Number.isFinite(count) && (!pending || count > 0) && (
                        <small className={pending ? 'is-pending' : undefined} title={`${count}${pending ? ' chờ duyệt' : ''}`}>
                          {formatCount.format(count)}{pending ? ' chờ duyệt' : ''}
                        </small>
                      )}
                    </Link>
                  )
                })}
              </nav>
          ))}
        </div>

        <div className="admin-sidebar__footer">
          <div className="admin-sidebar__account">
            <img src="/images/admin-avatar.jpg" width="30" height="30" alt="" />
            <span><strong>Quản trị viên</strong><small>Admin console</small></span>
          </div>
          <button type="button" onClick={handleLogout} className="admin-sidebar__link" aria-label="Đăng xuất" title={collapsed ? 'Đăng xuất' : undefined}>
            <span className="material-symbols-outlined" aria-hidden="true">logout</span>
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      <div className="admin-shell-content min-h-screen">
        <header className="sticky top-0 z-40 border-b border-[#dbe3e0] bg-white/90 backdrop-blur">
          <div className="admin-header-row flex min-h-[52px] items-center justify-between gap-3 px-3 py-2 sm:px-4">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-2 lg:hidden">
                <button
                  type="button"
                  aria-label="Mở menu quản trị"
                  aria-expanded={mobileNavOpen}
                  aria-controls="admin-sidebar"
                  onClick={() => setMobileNavOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-md border border-[#d7e1de] bg-white text-slate-600 transition hover:bg-[#f5f8f7] hover:text-slate-900"
                >
                  <span className="material-symbols-outlined text-[20px]">menu</span>
                </button>
                <span className="truncate text-[11px] font-extrabold uppercase tracking-[0.16em] text-slate-500">MYCODER</span>
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                <span>Quản trị</span>
                <span className="text-slate-300">/</span>
                <span className="text-slate-600">{activeItem.label}</span>
              </div>
              <h1 className="mt-0.5 text-[16px] font-extrabold tracking-tight text-slate-950 sm:truncate sm:text-[17px]">{title}</h1>
            </div>

            <div className="admin-header-actions flex items-center justify-end gap-2 self-start sm:self-auto">
              {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
              <DashboardFunctionSearch items={allNavItems} placeholder="Tìm nhanh trong hệ thống" label="Tìm chức năng quản trị" />
              <div className="hidden h-8 items-center gap-1.5 rounded-md border border-[#d7e1de] bg-white px-2.5 text-[12px] font-semibold text-[#4d5d5c] md:flex">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Đang hoạt động
              </div>
              <button
                type="button"
                aria-label="Thông báo"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#d7e1de] bg-white text-slate-500 transition hover:bg-[#f5f8f7] hover:text-slate-900"
              >
                <span className="material-symbols-outlined text-[18px]">notifications</span>
              </button>
            </div>
          </div>
        </header>

        <main className="space-y-4 px-3 py-3 sm:px-4 sm:py-4">
          {subtitle ? (
            <div className="border-l-4 border-[#b7d8d0] pl-3">
              <p className="max-w-3xl text-[12.5px] font-medium leading-5 text-[#5f726f]">{subtitle}</p>
            </div>
          ) : null}
          {children}
        </main>
      </div>
    </div>
  )
}
