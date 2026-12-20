import CandidateDashboardHeader from './CandidateDashboardHeader.jsx'
import DashboardSidebar from './DashboardSidebar.jsx'
import useDashboardTheme from '../hooks/useDashboardTheme.js'
import useEmployerSidebar from '../hooks/useEmployerSidebar.js'
import './employer-dashboard-layout.css'

export default function EmployerDashboardLayout({ activeKey, title, children }) {
  const [collapsed, toggleSidebar] = useEmployerSidebar()
  const [darkMode, setDarkMode] = useDashboardTheme()

  return (
    <div className={`candidate-dashboard-shell employer-dashboard-shell${collapsed ? ' candidate-dashboard-shell--sidebar-collapsed' : ''}${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <DashboardSidebar activeKey={activeKey} collapsed={collapsed} onToggleCollapse={toggleSidebar} />
      <main className="candidate-dashboard-main">
        <CandidateDashboardHeader employer title={title} darkMode={darkMode} onToggleTheme={() => setDarkMode(!darkMode)} />
        <div className="employer-dashboard-content">{children}</div>
      </main>
    </div>
  )
}
