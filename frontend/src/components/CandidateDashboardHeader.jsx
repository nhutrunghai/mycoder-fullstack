import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getWallet } from '../api/walletService.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { queryKeys } from '../lib/queryKeys.js'
import UserAvatar from './UserAvatar.jsx'
import DashboardFunctionSearch from './DashboardFunctionSearch.jsx'
import { profileText } from '../utils/profileText.js'

const destinations = [
  { label: 'Tổng quan', description: 'Theo dõi hoạt động tài khoản', icon: 'dashboard', to: '/dashboard', keywords: 'dashboard tong quan' },
  { label: 'CV đã tải lên', description: 'Quản lý và tải CV', icon: 'description', to: '/uploaded-cvs', keywords: 'cv ho so resume upload tai len' },
  { label: 'Việc đã ứng tuyển', description: 'Theo dõi các đơn ứng tuyển', icon: 'assignment_turned_in', to: '/jobs', keywords: 'ung tuyen don ho so tien trinh' },
  { label: 'Ví & nạp tiền', description: 'Số dư và lịch sử giao dịch', icon: 'account_balance_wallet', to: '/wallet/top-up', keywords: 'vi nap tien giao dich thanh toan' },
  { label: 'Thông báo', description: 'Xem thông báo của bạn', icon: 'notifications_none', to: '/notifications', keywords: 'thong bao tin nhan' },
  { label: 'Hồ sơ cá nhân', description: 'Xem và chỉnh sửa hồ sơ', icon: 'person', to: '/user/profile', keywords: 'ho so ca nhan profile tai khoan' },
  { label: 'Cài đặt tài khoản', description: 'Thông tin và cài đặt tài khoản', icon: 'settings', to: '/user/settings', keywords: 'cai dat tai khoan email dien thoai' },
  { label: 'Việc đã lưu', description: 'Xem các việc làm yêu thích', icon: 'favorite', to: '/favorites', keywords: 'yeu thich viec da luu bookmark' },
]

const employerDestinations = [
  { label: 'Hồ sơ công ty', description: 'Thông tin và giới thiệu công ty', icon: 'domain', to: '/employer/company', keywords: 'cong ty gioi thieu logo website' },
  { label: 'Tổng quan', description: 'Dashboard nhà tuyển dụng', icon: 'dashboard', to: '/employer-dashboard', keywords: 'dashboard tong quan' },
  { label: 'Tin tuyển dụng', description: 'Danh sách và trạng thái tin', icon: 'checklist', to: '/employer-job-list', keywords: 'job viec lam tin tuyen dung' },
  { label: 'Đăng tin mới', description: 'Tạo tin tuyển dụng', icon: 'add', to: '/employer-post-job', keywords: 'dang tin tao job' },
  { label: 'Hồ sơ đã nhận', description: 'Danh sách ứng viên', icon: 'description', to: '/employer-received-cv', keywords: 'ho so ung vien cv' },
  { label: 'Quảng cáo', description: 'Quản lý quảng cáo việc làm', icon: 'rocket_launch', to: '/employer-job-promotions', keywords: 'quang cao goi promo' },
  { label: 'Ví & nạp tiền', description: 'Số dư và lịch sử giao dịch', icon: 'account_balance_wallet', to: '/employer-wallet', keywords: 'vi nap tien giao dich' },
  { label: 'Thông báo', description: 'Thông báo nhà tuyển dụng', icon: 'notifications_none', to: '/employer-notifications', keywords: 'thong bao' },
]

export default function CandidateDashboardHeader({ title, subtitle, leading, darkMode, onToggleTheme, employer = false }) {
  const { profile } = useCurrentUser()
  const wallet = useQuery({ queryKey: queryKeys.wallet.details, queryFn: getWallet })
  const balance = wallet.isError ? '—' : wallet.isLoading ? '...' : Number(wallet.data?.balance || 0).toLocaleString('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 })
  const displayName = profileText(profile?.fullName || profile?.username || 'Tài khoản')
  const shortcuts = employer ? employerDestinations : destinations

  return (
    <header className="candidate-dashboard-header">
      <div className="candidate-dashboard-header__leading">
        {leading || (
          <div className="candidate-dashboard-greeting">
            <h1>{title}</h1>
            {subtitle && <span>{subtitle}</span>}
          </div>
        )}
      </div>
      <div className="candidate-dashboard-header__actions">
        <DashboardFunctionSearch items={shortcuts} />
        <Link
          to={employer ? '/employer-wallet' : '/wallet/top-up'}
          className="candidate-dashboard-header__wallet"
          aria-label={employer ? `Ví: ${balance}, Nạp tiền` : `Số dư ví: ${balance}`}
          title="Mở ví và nạp tiền"
        >
          <span className="material-symbols-outlined" aria-hidden="true">{employer ? 'credit_card' : 'account_balance_wallet'}</span>
          <span className="candidate-dashboard-header__wallet-copy">
            <span className="candidate-dashboard-header__wallet-label">{employer ? 'Ví:' : 'Ví'}</span>
            <strong>{balance}</strong>
          </span>
          {employer && (
            <span className="employer-wallet-topup">
              <span className="material-symbols-outlined" aria-hidden="true">add</span>
              Nạp tiền
            </span>
          )}
        </Link>
        <button type="button" className="candidate-dashboard-header__icon-button candidate-dashboard-header__theme-toggle" onClick={onToggleTheme} aria-label={darkMode ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'} aria-pressed={darkMode} title={darkMode ? 'Giao diện sáng' : 'Giao diện tối'}>
          <span className="material-symbols-outlined" aria-hidden="true">{darkMode ? 'light_mode' : 'dark_mode'}</span>
        </button>
        <Link className="candidate-dashboard-header__icon-button" aria-label="Mở thông báo" title="Thông báo" to={employer ? '/employer-notifications' : '/notifications'}>
          <span className="material-symbols-outlined" aria-hidden="true">notifications_none</span>
        </Link>
        <div className="candidate-dashboard-header__divider" aria-hidden="true" />
        <Link to={employer ? '/employer/company' : '/user/profile'} title={employer ? 'Hồ sơ công ty' : 'Hồ sơ cá nhân'} className="candidate-dashboard-header__profile">
          <UserAvatar src={profile?.avatar} name={displayName} className="h-8 w-8" textClassName="text-[10px]" />
          <span className="candidate-dashboard-header__profile-name">{displayName}</span>
        </Link>
      </div>
    </header>
  )
}
