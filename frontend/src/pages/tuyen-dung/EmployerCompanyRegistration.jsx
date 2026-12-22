import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Navigate, useNavigate } from 'react-router-dom'
import { changeCompanyImage, createCompanyProfile, getOwnCompany } from '../../data/apiClient.js'
import useCurrentUser from '../../hooks/useCurrentUser.js'
import CompanyProfileForm from './CompanyProfileForm.jsx'
import './employer-profile.css'

export default function EmployerCompanyRegistration() {
  const navigate = useNavigate()
  const client = useQueryClient()
  const { profile } = useCurrentUser()
  const query = useQuery({ queryKey: ['employer', 'company', profile?.id], queryFn: getOwnCompany, retry: false })

  async function register(payload, files) {
    await createCompanyProfile(payload)
    let failed = false
    for (const [kind, images] of Object.entries(files)) for (const file of images) {
      try { await changeCompanyImage(kind, file) } catch { failed = true }
    }
    await client.invalidateQueries({ queryKey: ['employer', 'overview'] })
    navigate(failed ? '/employer/company' : '/employer-dashboard', {
      replace: true,
      state: { toast: failed
        ? { type: 'error', message: 'Đã gửi hồ sơ, nhưng một số ảnh chưa tải lên. Bạn có thể bổ sung tại đây.' }
        : { type: 'success', message: 'Đã gửi hồ sơ công ty. Vui lòng chờ xác minh.' } },
    })
  }

  if (query.data) return <Navigate replace to="/employer/company" />
  return <div className="employer-profile">
    <section className="employer-profile__state cp-registration"><h2>Đăng ký hồ sơ công ty</h2><p>Hồ sơ sẽ được gửi để xác minh trước khi mở các chức năng tuyển dụng.</p></section>
    {query.isPending ? <p role="status">Đang kiểm tra hồ sơ…</p>
      : query.error && query.error.status !== 404 ? <p role="alert">{query.error.message} <button className="employer-profile__button" onClick={() => query.refetch()}>Thử lại</button></p>
      : <CompanyProfileForm onSave={register} />}
  </div>
}
