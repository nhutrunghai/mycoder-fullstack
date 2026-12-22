import { useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { getOwnCompany, updateOwnCompany, changeCompanyImage } from '../../data/apiClient.js'
import UserAvatar from '../../components/UserAvatar.jsx'
import useCurrentUser from '../../hooks/useCurrentUser.js'
import useEmployerOverview from '../../hooks/useEmployerOverview.js'
import { profileText } from '../../utils/profileText.js'
import { companyProgress } from '../../utils/companyProgress.js'
import CompanyProfileForm, { Icon } from './CompanyProfileForm.jsx'
import { checkCompanyImages, imageAccept } from '../../utils/companyImages.js'
import './employer-profile.css'

function Fact({ label, children, wide }) {
  return <div className={wide ? 'employer-profile__field--wide' : undefined}><dt>{label}</dt><dd>{children || 'Chưa cập nhật'}</dd></div>
}

function Panel({ title, children }) {
  return <section className="employer-profile__details"><header className="employer-profile__details-header"><h2>{title}</h2></header>{children}</section>
}

export default function EmployerProfile() {
  const { profile } = useCurrentUser()
  const { query: overview } = useEmployerOverview()
  const client = useQueryClient()
  const [params, setParams] = useSearchParams()
  const editing = params.get('edit') === '1'
  const location = useLocation()
  const [notice, setNotice] = useState(location.state?.toast)
  const [busy, setBusy] = useState(false)
  const galleryInput = useRef()
  const key = ['employer', 'company', profile?.id]
  const query = useQuery({ queryKey: key, queryFn: getOwnCompany, retry: false, staleTime: 0 })
  const company = query.data
  if (query.isPending) return <div className="employer-profile" role="status">Đang tải hồ sơ…</div>
  if (!company) return <div className="employer-profile"><section className="employer-profile__state">
    {query.error?.status === 404 ? <><h2>Chưa có hồ sơ công ty</h2><Link className="employer-profile__button is-primary" to="/employer/company-registration">Đăng ký công ty</Link></>
      : <><p role="alert">{query.error?.message}</p><button className="employer-profile__button" onClick={() => query.refetch()}>Thử lại</button></>}
  </section></div>

  const { percent, checks } = companyProgress(company)
  const text = field => profileText(company[field])
  const photos = company.gallery || []
  const website = /^https?:\/\//i.test(company.website) ? company.website : ''
  const count = overview.data?.stats?.openJobs
  function refresh() {
    void client.invalidateQueries({ queryKey: ['company', 'public'] })
    void client.invalidateQueries({ queryKey: ['employer', 'overview'] })
  }
  function edit() {
    setNotice(null)
    setParams({ edit: '1' })
    window.scrollTo(0, 0)
  }
  async function save(changes) {
    if (Object.keys(changes).length) {
      client.setQueryData(key, await updateOwnCompany(changes))
      refresh()
      setNotice({ message: 'Đã lưu hồ sơ công ty.' })
    }
    setParams({}, { replace: true })
    window.scrollTo(0, 0)
  }
  async function media(kind, files, imageKey) {
    if (busy || (files && !files.length)) return
    if (!files && !window.confirm('Xóa ảnh này khỏi hồ sơ công ty?')) return
    setBusy(true)
    setNotice({ message: files ? 'Đang tải ảnh…' : 'Đang xóa ảnh…' })
    try {
      if (files) {
        checkCompanyImages(files)
        if (kind === 'gallery' && photos.length + files.length > 6) throw new Error(`Bạn chỉ có thể thêm ${6 - photos.length} ảnh.`)
        for (const file of files) await changeCompanyImage(kind, file)
      } else await changeCompanyImage(kind, null, imageKey)
      setNotice({ message: 'Đã cập nhật hình ảnh.' })
    } catch (err) { setNotice({ type: 'error', message: err.message }) }
    finally {
      await query.refetch()
      refresh()
      setBusy(false)
    }
  }
  function imageControl(kind, label, exists) {
    return <div className="cp-media">
      <label title={`Tải ${label}`}><Icon>photo_camera</Icon><input disabled={busy} type="file" accept={imageAccept} aria-label={`Tải ${label}`} onChange={e => { media(kind, [...e.target.files]); e.target.value = '' }} /></label>
      {exists && <button type="button" disabled={busy} title={`Xóa ${label}`} aria-label={`Xóa ${label}`} onClick={() => media(kind)}><Icon>delete</Icon></button>}
    </div>
  }
  return <div className="employer-profile">
    <div className="cp-hero">
      <div className="cp-cover">{company.cover?.url && <img src={company.cover.url} alt="" />}{imageControl('cover', 'ảnh bìa', company.cover)}</div>
      <div className="employer-profile__identity">
        <div className="cp-logo"><UserAvatar key={company.logo} src={company.logo} name={text('company_name')} className="employer-profile__avatar is-company" textClassName="text-3xl" imageClassName="object-contain" />{imageControl('logo', 'logo', company.logo)}</div>
        <div className="employer-profile__name">
          <div className="cp-title"><h2>{text('company_name')}</h2>
            <span className={`employer-profile__status${company.verified ? ' is-verified' : ''}`}><Icon>{company.verified ? 'verified' : 'schedule'}</Icon>{company.verified ? 'Đã xác minh doanh nghiệp' : 'Chờ xác minh'}</span></div>
          <p>{[text('industry'), company.company_size && `Quy mô: ${text('company_size')}`, company.founded_year && `Thành lập: ${company.founded_year}`].filter(Boolean).join('  •  ')}</p>
          <p><Icon>location_on</Icon> {text('address')}{website && <> · <Icon>language</Icon> {website.split('/')[2]}</>}</p>
        </div>
        <div className="cp-buttons">
          {company.verified && <Link className="employer-profile__button" target="_blank" rel="noopener noreferrer" to={`/companies/${company._id}`}><Icon>visibility</Icon>Xem trang công khai</Link>}
          {!editing && <button className="employer-profile__button is-primary" onClick={edit}><Icon>edit</Icon>Chỉnh sửa hồ sơ</button>}
        </div>
      </div>
    </div>
    {notice && <p role={notice.type === 'error' ? 'alert' : 'status'} className={`employer-profile__feedback${notice.type === 'error' ? ' is-error' : ''}`}>{notice.message}</p>}
    <div className="cp-columns">
      {editing ? <CompanyProfileForm record={company} onSave={save} onCancel={() => setParams({}, { replace: true })} /> :
        <div>
          <Panel title="Thông tin chung"><dl className="employer-profile__fields">
            <Fact label="Tên công ty pháp lý">{text('legal_name')}</Fact>
            <Fact label="Lĩnh vực hoạt động">{text('industry')}</Fact>
            <Fact label="Quy mô công ty">{text('company_size')}</Fact>
            <Fact label="Website doanh nghiệp">{website && <a href={website} rel="noopener noreferrer" target="_blank">{website}</a>}</Fact>
            <Fact label="Năm thành lập">{company.founded_year}</Fact>
            <Fact label="Mã số thuế">{text('tax_code')}</Fact>
            <Fact label="Giới thiệu công ty" wide>{text('description')}</Fact>
          </dl></Panel>
          <Panel title="Địa chỉ & Văn phòng làm việc"><dl className="cp-offices">
            {[company.address, ...(company.offices || [])].map((office, i) => <Fact key={i} label={<><Icon>location_on</Icon> {i ? `Văn phòng ${i}` : 'Trụ sở chính'}</>}>{profileText(office)}</Fact>)}
          </dl></Panel>
          <Panel title="Thông tin liên hệ & Người đại diện"><dl className="employer-profile__fields">
            <Fact label="Người đại diện">{[text('representative'), text('representative_title')].filter(Boolean).join('\n')}</Fact>
            <Fact label="Email liên hệ tuyển dụng">{text('contact_email')}</Fact><Fact label="Số điện thoại">{text('contact_phone')}</Fact>
          </dl></Panel>
        </div>}
      <aside>
        <section className="employer-profile__state">
          <div className="cp-ring" aria-hidden="true" style={{ '--progress': `${percent}%` }} />
          <h2>Độ hoàn thiện hồ sơ</h2><p>Mức độ hoàn thiện: {percent}%</p>
          <ul>{checks.map(([label, done]) => <li key={label} className={done ? 'cp-done' : ''}><Icon>{done ? 'check' : 'warning'}</Icon>{label}{!done && ' (Còn thiếu)'}</li>)}</ul>
          {!editing && <button className="employer-profile__button cp-complete" onClick={edit}>{percent === 100 ? 'Cập nhật hồ sơ công ty' : 'Hoàn thiện hồ sơ công ty'}</button>}
        </section>
        <section className="employer-profile__state">
          <h2>Hình ảnh văn phòng & Văn hóa</h2>
          <div className="cp-row">Hình ảnh ({photos.length}/6)
            <input ref={galleryInput} type="file" multiple hidden accept={imageAccept} aria-label="Ảnh văn phòng" onChange={e => { media('gallery', [...e.target.files]); e.target.value = '' }} />
            {photos.length < 6 && <button disabled={busy} onClick={() => galleryInput.current.click()}><Icon>add</Icon> Thêm ảnh</button>}
          </div>
          <div className="cp-gallery">
            {photos.map((photo, i) => <div key={photo.key}><a href={photo.url} target="_blank" rel="noopener noreferrer"><img alt={`Văn phòng ${i + 1}`} src={photo.url} /></a>
              <button title="Xóa ảnh" aria-label={`Xóa ảnh ${i + 1}`} disabled={busy} onClick={() => media('gallery', null, photo.key)}><Icon>close</Icon></button></div>)}
            {Array.from({ length: Math.max(0, 3 - photos.length) }, (_, i) => <button key={i} disabled={busy} aria-label="Chọn ảnh văn phòng" onClick={() => galleryInput.current.click()}><Icon>image</Icon></button>)}
          </div>
          <p>PNG, JPEG hoặc WebP · Tối đa 4 MB mỗi ảnh</p>
        </section>
        {company.verified && <section className="employer-profile__state">
          <h2>Tin tuyển dụng đang mở</h2>
          <div className="cp-row"><span>{count != null ? `${count} vị trí đang tuyển` : 'Chưa có số liệu'}</span><Link to="/employer-job-list">Quản lý tin <Icon>arrow_forward</Icon></Link></div>
        </section>}
      </aside>
    </div>
  </div>
}
