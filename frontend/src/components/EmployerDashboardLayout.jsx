import CandidateDashboardHeader from './CandidateDashboardHeader.jsx'
import DashboardSidebar from './DashboardSidebar.jsx'
import useDashboardTheme from '../hooks/useDashboardTheme.js'
import useEmployerSidebar from '../hooks/useEmployerSidebar.js'
import { useQuery } from '@tanstack/react-query'
import { EmployerOverviewContext } from '../hooks/useEmployerOverview.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { loadEmployerDashboardOverview } from '../data/apiClient.js'
import { getWallet } from '../api/walletService.js'
import { queryKeys } from '../lib/queryKeys.js'
import './employer-dashboard-layout.css'

export default function EmployerDashboardLayout({ activeKey, title, children }) {
  const [collapsed, toggleSidebar] = useEmployerSidebar()
  const [darkMode, setDarkMode] = useDashboardTheme()
  const overview = activeKey === 'dashboard'
  const { profile } = useCurrentUser()
  const query = useQuery({ queryKey: ['employer', 'overview', profile?.id], queryFn: () => loadEmployerDashboardOverview({ force: true }), retry: false, staleTime: overview ? 0 : 30_000 })
  const wallet = useQuery({ queryKey: queryKeys.wallet.details, queryFn: getWallet })
  const balance = wallet.data && !wallet.isError ? `${Number(wallet.data.balance).toLocaleString('vi-VN')} ₫` : null
  const name = query.data?.company?.company_name
  const subtitle = overview
    ? `${name ? `Chào mừng trở lại, ${name} • ` : ''}Quản lý tin tuyển dụng và hồ sơ ứng viên`
    : title === 'Hồ sơ đã nhận' ? 'Quản lý, đánh giá và cập nhật trạng thái ứng viên ứng tuyển vào các vị trí' : undefined

  return (
    <div className={`candidate-dashboard-shell employer-dashboard-shell${collapsed ? ' candidate-dashboard-shell--sidebar-collapsed' : ''}${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <DashboardSidebar activeKey={activeKey} badges={{ 'received-cv': query.data?.stats?.totalApplications?.toString(), wallet: balance }} collapsed={collapsed} onToggleCollapse={toggleSidebar} />
      <main className="candidate-dashboard-main">
        <CandidateDashboardHeader employer title={overview ? 'Tổng quan nhà tuyển dụng' : title} subtitle={subtitle} darkMode={darkMode} onToggleTheme={() => setDarkMode(!darkMode)} />
        <EmployerOverviewContext.Provider value={{ query, balance }}><div className="employer-dashboard-content">{children}</div></EmployerOverviewContext.Provider>
      </main>
    </div>
  )
}
