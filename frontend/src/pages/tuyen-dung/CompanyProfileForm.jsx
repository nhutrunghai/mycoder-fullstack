import { useState } from 'react'
import { profileText } from '../../utils/profileText.js'
import { checkCompanyImages, imageAccept } from '../../utils/companyImages.js'

const groups = [
  ['Thông tin chung', [
    ['company_name', 'Tên hiển thị', 100, 'required'], ['legal_name', 'Tên công ty pháp lý', 160],
    ['industry', 'Lĩnh vực hoạt động', 160], ['company_size', 'Quy mô công ty', 60],
    ['website', 'Website doanh nghiệp', 2048, 'url'], ['founded_year', 'Năm thành lập', 4, 'number'],
    ['tax_code', 'Mã số thuế', 14], ['description', 'Giới thiệu công ty', 500, 'textarea'],
  ]],
  ['Địa chỉ & Văn phòng làm việc', [['address', 'Trụ sở chính', 100, 'required'], ['offices', 'Văn phòng khác (mỗi địa chỉ một dòng)', 1004, 'textarea']]],
  ['Thông tin liên hệ & Người đại diện', [
    ['representative', 'Người đại diện', 100], ['representative_title', 'Chức vụ', 100],
    ['contact_email', 'Email liên hệ tuyển dụng', 254, 'email'], ['contact_phone', 'Số điện thoại', 25, 'tel'],
  ]],
]

export function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function valuesOf(record) {
  return Object.fromEntries(groups.flatMap(([, fields]) => fields.map(([key]) => [key, key === 'offices'
    ? (record?.offices || []).map(profileText).join('\n') : profileText(record?.[key])])))
}

export default function CompanyProfileForm({ record, onSave, onCancel }) {
  const [initial] = useState(() => valuesOf(record))
  const [values, setValues] = useState(initial)
  const [files, setFiles] = useState({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  async function submit(event) {
    event.preventDefault()
    setError('')
    const payload = {}
    for (const [key, raw] of Object.entries(values)) {
      const value = raw.trim()
      if (record && value === initial[key]) continue
      if (!record && !value) continue
      payload[key] = key === 'founded_year' ? (value ? Number(value) : null) : key === 'offices' ? value.split('\n').map(s => s.trim()).filter(Boolean) : value
    }
    try {
      if (payload.offices?.length > 5 || payload.offices?.some(s => s.length < 2 || s.length > 200)) throw new Error('Nhập tối đa 5 địa chỉ văn phòng, mỗi địa chỉ từ 2 đến 200 ký tự.')
      checkCompanyImages(Object.values(files).flat())
      if (files.gallery?.length > 6) throw new Error('Chỉ chọn tối đa 6 ảnh văn phòng.')
      setSaving(true)
      await onSave(payload, files)
    } catch (err) { setError(err.message) }
    finally { setSaving(false) }
  }
  return <form onSubmit={submit} className="cp-form">
    {error && <p className="employer-profile__feedback is-error" role="alert">{error}</p>}
    {groups.map(([title, fields]) => <section className="employer-profile__details" key={title}>
      <header className="employer-profile__details-header"><h2>{title}</h2></header>
      <fieldset className="employer-profile__fields" disabled={saving}>{fields.map(([key, label, max, type]) => {
        const props = { name: key, value: values[key], onChange: e => setValues({ ...values, [key]: e.target.value }) }
        return <label key={key} className={type === 'textarea' ? 'employer-profile__field--wide' : undefined}>
          {label}{type === 'required' && ' *'}
          {type === 'textarea' ? <textarea {...props} maxLength={max} rows={4} /> : <input {...props} type={!type || type === 'required' ? 'text' : type} required={type === 'required'} minLength={type === 'required' ? 2 : undefined} maxLength={max} min={type === 'number' ? 1800 : undefined} max={type === 'number' ? new Date().getFullYear() : undefined} />}
        </label>
      })}</fieldset>
    </section>)}
    {!record && <section className="employer-profile__details">
      <header className="employer-profile__details-header"><h2>Hình ảnh công ty</h2></header>
      <fieldset className="employer-profile__fields" disabled={saving}>{[['logo', 'Logo'], ['cover', 'Ảnh bìa'], ['gallery', 'Ảnh văn phòng (tối đa 6)']].map(([kind, label]) =>
        <label key={kind}>{label}<input type="file" accept={imageAccept} multiple={kind === 'gallery'} onChange={e => setFiles({ ...files, [kind]: Array.from(e.target.files) })} /></label>
      )}</fieldset>
    </section>}
    <div className="employer-profile__actions">
      {onCancel && <button className="employer-profile__button" type="button" onClick={onCancel} disabled={saving}>Hủy</button>}
      <button className="employer-profile__button is-primary" disabled={saving}>{saving ? 'Đang lưu…' : record ? 'Lưu thay đổi' : 'Gửi hồ sơ xác minh'}</button>
    </div>
  </form>
}
