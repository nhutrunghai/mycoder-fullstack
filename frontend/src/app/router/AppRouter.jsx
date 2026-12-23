import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import RequireAuth from '../../components/RequireAuth.jsx'
import RequireEmployerCompany from '../../components/RequireEmployerCompany.jsx'
import PageLoader from '../../components/feedback/PageLoader.jsx'
import FloatingQuickActions from '../../components/home/FloatingQuickActions.jsx'
import useCurrentUser from '../../hooks/useCurrentUser.js'

const Home = lazy(() => import('../../App.jsx'))
const Dashboard = lazy(() => import('../../pages/Dashboard.jsx'))
const JobList = lazy(() => import('../../pages/JobList.jsx'))
const Notifications = lazy(() => import('../../pages/Notifications.jsx'))
const UploadedCvs = lazy(() => import('../../pages/UploadedCvs.jsx'))
const AuthPortal = lazy(() => import('../../pages/AuthPortal.jsx'))
const VerifyEmail = lazy(() => import('../../pages/VerifyEmail.jsx'))
const JobDetail = lazy(() => import('../../pages/JobDetail.jsx'))
const CompanyProfile = lazy(() => import('../../pages/CompanyProfile.jsx'))
const Favorites = lazy(() => import('../../pages/Favorites.jsx'))
const SearchJobs = lazy(() => import('../../pages/SearchJobs.jsx'))
const AIAgent = lazy(() => import('../../pages/AIAgent.jsx'))
const Blog = lazy(() => import('../../pages/Blog.jsx'))
const Tools = lazy(() => import('../../pages/Tools.jsx'))
const UserProfileEdit = lazy(() => import('../../pages/UserProfileEdit.jsx'))
const UserPublicProfile = lazy(() => import('../../pages/UserPublicProfile.jsx'))
const UserSettings = lazy(() => import('../../pages/UserSettings.jsx'))
const WalletTopUp = lazy(() => import('../../pages/WalletTopUp.jsx'))

const EmployerOverviewDashboard = lazy(() => import('../../pages/tuyen-dung/EmployerOverviewDashboard.jsx'))
const EmployerDashboardLayout = lazy(() => import('../../components/EmployerDashboardLayout.jsx'))
const EmployerProfile = lazy(() => import('../../pages/tuyen-dung/EmployerProfile.jsx'))
const EmployerCompanyRegistration = lazy(() => import('../../pages/tuyen-dung/EmployerCompanyRegistration.jsx'))
const EmployerRecruitmentDashboard = lazy(() => import('../../pages/tuyen-dung/EmployerRecruitmentDashboard.jsx'))
const EmployerJobList = lazy(() => import('../../pages/tuyen-dung/EmployerJobList.jsx'))
const EmployerReceivedProfiles = lazy(() => import('../../pages/tuyen-dung/EmployerReceivedProfiles.jsx'))
const EmployerCandidateDetail = lazy(() => import('../../pages/tuyen-dung/EmployerCandidateDetail.jsx'))
const EmployerNotifications = lazy(() => import('../../pages/tuyen-dung/EmployerNotifications.jsx'))
const EmployerJobPromotions = lazy(() => import('../../pages/tuyen-dung/EmployerJobPromotions.jsx'))
const EmployerJobPromotionDetail = lazy(() => import('../../pages/tuyen-dung/EmployerJobPromotionDetail.jsx'))

const AdminLogin = lazy(() => import('../../pages/admin/AdminLogin.jsx'))
const AdminDashboard = lazy(() => import('../../pages/admin/AdminDashboard.jsx'))
const AdminUsers = lazy(() => import('../../pages/admin/AdminUsers.jsx'))
const AdminCompanies = lazy(() => import('../../pages/admin/AdminCompanies.jsx'))
const AdminJobs = lazy(() => import('../../pages/admin/AdminJobs.jsx'))
const AdminJobCategories = lazy(() => import('../../pages/admin/AdminJobCategories.jsx'))
const AdminJobPromotions = lazy(() => import('../../pages/admin/AdminJobPromotions.jsx'))
const AdminJobPromotionPlans = lazy(() => import('../../pages/admin/AdminJobPromotionPlans.jsx'))
const AdminWalletTransactions = lazy(() => import('../../pages/admin/AdminWalletTransactions.jsx'))
const AdminSePayConfig = lazy(() => import('../../pages/admin/AdminSePayConfig.jsx'))
const AdminRagChatConfig = lazy(() => import('../../pages/admin/AdminRagChatConfig.jsx'))
const AdminPolicies = lazy(() => import('../../pages/admin/AdminPolicies.jsx'))
const AdminAuditLogs = lazy(() => import('../../pages/admin/AdminAuditLogs.jsx'))

const protectedPage = (element) => <RequireAuth>{element}</RequireAuth>
const employerPage = (activeKey, title, element, requireCompany = true) => protectedPage(
  <EmployerDashboardLayout activeKey={activeKey} title={title}>
    {requireCompany ? <RequireEmployerCompany>{element}</RequireEmployerCompany> : element}
  </EmployerDashboardLayout>
)

const QUICK_ACTION_PUBLIC_PATHS = new Set([
  '/',
  '/search-jobs',
  '/job-detail',
  '/blog',
  '/tools',
  '/favorites',
])

function isQuickActionPublicRoute(pathname) {
  return QUICK_ACTION_PUBLIC_PATHS.has(pathname)
    || pathname.startsWith('/job-detail/')
    || pathname.startsWith('/companies/')
}

function GlobalFloatingQuickActions() {
  const { pathname } = useLocation()
  const session = useCurrentUser()
  const normalizedPathname = pathname.replace(/\/+$/, '') || '/'

  if (!isQuickActionPublicRoute(normalizedPathname)) return null

  return <FloatingQuickActions isAuthenticated={session.isAuthenticated} />
}

export default function AppRouter() {
  return (
    <>
      <Suspense fallback={<PageLoader />}>
        <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<AuthPortal mode="login" />} />
        <Route path="/register" element={<AuthPortal mode="register" />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<AuthPortal mode="forgot" />} />
        <Route path="/reset-password" element={<AuthPortal mode="reset" />} />
        <Route path="/job-detail" element={<JobDetail />} />
        <Route path="/job-detail/:id" element={<JobDetail />} />
        <Route path="/companies/:id" element={<CompanyProfile />} />
        <Route path="/search-jobs" element={<SearchJobs />} />
        <Route path="/ai-agent" element={<AIAgent />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/tools" element={<Tools />} />
        <Route path="/user/profile/:id" element={<UserPublicProfile />} />

        <Route path="/dashboard" element={protectedPage(<Dashboard />)} />
        <Route path="/jobs" element={protectedPage(<JobList />)} />
        <Route path="/notifications" element={protectedPage(<Notifications />)} />
        <Route path="/uploaded-cvs" element={protectedPage(<UploadedCvs />)} />
        <Route path="/favorites" element={protectedPage(<Favorites />)} />
        <Route path="/user/profile" element={protectedPage(<UserPublicProfile />)} />
        <Route path="/user/profile/edit" element={protectedPage(<UserProfileEdit />)} />
        <Route path="/user/settings" element={protectedPage(<UserSettings />)} />
        <Route path="/wallet/top-up" element={protectedPage(<WalletTopUp />)} />

        <Route path="/employer-dashboard" element={employerPage('dashboard', 'Tổng quan', <EmployerOverviewDashboard />, false)} />
        <Route path="/employer/profile" element={<Navigate to="/employer/company" replace />} />
        <Route path="/employer/company" element={employerPage('company', 'Hồ sơ công ty', <EmployerProfile />, false)} />
        <Route path="/employer/company-registration" element={employerPage('company', 'Hồ sơ công ty', <EmployerCompanyRegistration />, false)} />
        <Route path="/employer-post-job" element={employerPage('post-job', 'Soạn tin tuyển dụng', <EmployerRecruitmentDashboard />)} />
        <Route path="/employer-job-list" element={employerPage('job-list', 'Quản lý tin tuyển dụng', <EmployerJobList />)} />
        <Route path="/employer-received-cv" element={employerPage('received-cv', 'Hồ sơ đã nhận', <EmployerReceivedProfiles />)} />
        <Route path="/employer-received-cv/:applicationId" element={employerPage('received-cv', 'Chi tiết ứng viên', <EmployerCandidateDetail />)} />
        <Route path="/employer-notifications" element={employerPage('notifications', 'Thông báo', <EmployerNotifications />)} />
        <Route path="/employer-job-promotions" element={employerPage('job-promotions', 'Quảng cáo', <EmployerJobPromotions />)} />
        <Route path="/employer-job-promotions/:promotionId" element={employerPage('job-promotions', 'Chi tiết quảng cáo', <EmployerJobPromotionDetail />)} />
        <Route path="/employer-wallet" element={employerPage('wallet', 'Ví & nạp tiền', <WalletTopUp embedded />, false)} />

        <Route path="/admin" element={<Navigate to="/admin/login" replace />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/dashboard" element={<AdminDashboard />} />
        <Route path="/admin/users" element={<AdminUsers />} />
        <Route path="/admin/companies" element={<AdminCompanies />} />
        <Route path="/admin/jobs" element={<AdminJobs />} />
        <Route path="/admin/job-categories" element={<AdminJobCategories />} />
        <Route path="/admin/job-promotions" element={<AdminJobPromotions />} />
        <Route path="/admin/job-promotion-plans" element={<AdminJobPromotionPlans />} />
        <Route path="/admin/wallet-transactions" element={<AdminWalletTransactions />} />
        <Route path="/admin/sepay-config" element={<AdminSePayConfig />} />
        <Route path="/admin/rag-chat-config" element={<AdminRagChatConfig />} />
        <Route path="/admin/policy-documents" element={<AdminPolicies />} />
        <Route path="/admin/audit-logs" element={<AdminAuditLogs />} />

        <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
      <GlobalFloatingQuickActions />
    </>
  )
}
