import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import Toast from '../components/Toast.jsx'
import {
  getUserSetting,
  requestChangePasswordOtp,
  resendVerificationMail,
  setNewPasswordWithOtp,
  updateUserSetting
} from '../api/userService.js'
import UserAccountLayout from '../components/layout/UserAccountLayout.jsx'
import './user-settings.css'

export default function UserSettings() {
  const [setting, setSetting] = useState(null)
  const [phone, setPhone] = useState('')
  const [passwordForm, setPasswordForm] = useState({
    newPassword: '',
    confirmNewPassword: '',
    OtpCode: ''
  })
  const [loading, setLoading] = useState(true)
  const [savingPhone, setSavingPhone] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [toast, setToast] = useState(null)

  useEffect(() => {
    getUserSetting()
      .then((settingData) => {
        setSetting(settingData)
        setPhone(settingData.phone || '')
      })
      .catch((error) => setToast({ type: 'error', message: error.message || 'Không thể tải cài đặt người dùng.' }))
      .finally(() => setLoading(false))
  }, [])

  const handlePhoneSubmit = async (event) => {
    event.preventDefault()
    setSavingPhone(true)
    try {
      const updated = await updateUserSetting({ phone })
      setSetting(updated)
      setToast({ type: 'success', message: updated.message || 'Đã cập nhật cài đặt người dùng.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể cập nhật cài đặt.' })
    } finally {
      setSavingPhone(false)
    }
  }

  const handleResendMail = async () => {
    try {
      const result = await resendVerificationMail()
      const latestSetting = await getUserSetting().catch(() => null)
      if (latestSetting) setSetting(latestSetting)
      setToast({ type: 'success', message: result.message || 'Đã gửi lại email xác minh.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể gửi lại email xác minh.' })
    }
  }

  const handleSendOtp = async () => {
    try {
      const result = await requestChangePasswordOtp()
      setToast({ type: 'success', message: result.message || 'Đã gửi OTP đổi mật khẩu qua email.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể gửi OTP đổi mật khẩu.' })
    }
  }

  const handlePasswordChange = async (event) => {
    event.preventDefault()
    setSavingPassword(true)
    try {
      const result = await setNewPasswordWithOtp(passwordForm)
      setPasswordForm({ newPassword: '', confirmNewPassword: '', OtpCode: '' })
      setToast({ type: 'success', message: result.message || 'Đã đặt mật khẩu mới.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể đặt mật khẩu mới.' })
    } finally {
      setSavingPassword(false)
    }
  }

  const handlePasswordField = (field, value) => {
    setPasswordForm((current) => ({ ...current, [field]: value }))
  }

  return (
    <UserAccountLayout activeAccountPath="/user/settings" className="user-settings-page">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <main className="user-settings-main mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-8">
        <header className="user-settings-heading mb-5 flex items-start gap-3">
          <Link to="/" aria-label="Về trang chủ" className="user-settings-back mt-0.5 text-slate-600">
            <span className="material-symbols-outlined !text-[20px]">arrow_back</span>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-slate-950">Cài đặt</h1>
            <p className="mt-1 text-sm text-slate-600">Quản lý thông tin liên hệ và bảo mật tài khoản.</p>
          </div>
        </header>

        {loading ? (
          <section className="user-settings-card rounded-lg border border-slate-200 bg-white px-5 py-4 text-sm font-medium text-slate-600">Đang tải cài đặt...</section>
        ) : (
          <div className="user-settings-layout grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
            <section className="space-y-4">
              <form className="user-settings-card rounded-lg border border-slate-200 bg-white p-5" onSubmit={handlePhoneSubmit}>
                <div className="mb-3">
                  <h2 className="text-base font-bold text-slate-950">Thông tin liên hệ</h2>
                  <p className="mt-1 text-[13px] text-slate-600">Cập nhật số điện thoại dùng cho hồ sơ tài khoản.</p>
                </div>
                <label className="block">
                  <span className="user-settings-label mb-1.5 block text-[13px] font-semibold text-slate-700">Số điện thoại</span>
                  <input
                    type="tel"
                    autoComplete="tel"
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    className="user-settings-input h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none"
                  />
                </label>
                <button type="submit" disabled={savingPhone} className="user-settings-primary mt-4 inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
                  {savingPhone ? 'Đang lưu...' : 'Cập nhật'}
                </button>
              </form>

              <section className="user-settings-card rounded-lg border border-slate-200 bg-white p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Email xác minh</h2>
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 text-[13px] text-slate-600">
                      <span>{setting?.email || '--'}</span>
                      <span aria-hidden="true" className="text-slate-300">|</span>
                      <span className={`font-semibold ${setting?.is_verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {setting?.is_verified ? 'Đã xác minh' : 'Chưa xác minh'}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Email hiện chỉ hỗ trợ xác minh lại; chức năng đổi email chưa được API hỗ trợ.</p>
                  </div>
                  <button type="button" onClick={handleResendMail} className="user-settings-secondary inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-700">
                    Gửi lại email
                  </button>
                </div>
              </section>

              <form className="user-settings-card rounded-lg border border-slate-200 bg-white p-5" onSubmit={handlePasswordChange}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-base font-bold text-slate-950">Đổi mật khẩu bằng OTP</h2>
                    <p className="mt-1 text-[13px] text-slate-600">Nhận mã qua email, sau đó nhập mật khẩu mới và OTP để cập nhật.</p>
                  </div>
                  <button type="button" onClick={handleSendOtp} className="user-settings-secondary inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-3.5 text-[13px] font-semibold text-slate-700">
                    Gửi OTP
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <label className="block">
                    <span className="user-settings-label mb-1.5 block text-[13px] font-semibold text-slate-700">Mật khẩu mới</span>
                    <input type="password" autoComplete="new-password" value={passwordForm.newPassword} onChange={(event) => handlePasswordField('newPassword', event.target.value)} className="user-settings-input h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none" />
                  </label>
                  <label className="block">
                    <span className="user-settings-label mb-1.5 block text-[13px] font-semibold text-slate-700">Nhập lại mật khẩu</span>
                    <input type="password" autoComplete="new-password" value={passwordForm.confirmNewPassword} onChange={(event) => handlePasswordField('confirmNewPassword', event.target.value)} className="user-settings-input h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none" />
                  </label>
                </div>
                <label className="mt-3 block">
                  <span className="user-settings-label mb-1.5 block text-[13px] font-semibold text-slate-700">Mã OTP</span>
                  <input
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={passwordForm.OtpCode}
                    onChange={(event) => handlePasswordField('OtpCode', event.target.value)}
                    className="user-settings-input h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none"
                    placeholder="Nhập OTP"
                  />
                </label>
                <button type="submit" disabled={savingPassword} className="user-settings-primary mt-4 inline-flex h-10 items-center justify-center rounded-lg px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
                  {savingPassword ? 'Đang cập nhật...' : 'Đặt mật khẩu mới'}
                </button>
              </form>
            </section>

            <aside className="user-settings-aside space-y-4">
              <section className="user-settings-card rounded-lg border border-slate-200 bg-white p-5">
                <h2 className="text-base font-bold text-slate-950">Thông tin hiện tại</h2>
                <dl className="user-settings-account-list mt-3">
                  <div><dt>Email</dt><dd>{setting?.email || '--'}</dd></div>
                  <div><dt>Điện thoại</dt><dd>{setting?.phone || '--'}</dd></div>
                  <div><dt>Tên đăng nhập</dt><dd>{setting?.username || '--'}</dd></div>
                </dl>
              </section>
              <Link
                to="/search-jobs"
                className="user-settings-promo"
                aria-label="Khám phá các cơ hội việc làm trên MYCODER"
              >
                <img
                  className="user-settings-promo-image"
                  src="/images/career-opportunity-banner.webp"
                  alt="Cơ hội tiếp theo bắt đầu từ đây. Mỗi lựa chọn mở ra một lối đi mới."
                  width="1000"
                  height="1429"
                  loading="lazy"
                  decoding="async"
                />
                <span className="user-settings-promo-link">
                  Khám phá việc làm
                  <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
                </span>
              </Link>
            </aside>
          </div>
        )}
      </main>
    </UserAccountLayout>
  )
}
