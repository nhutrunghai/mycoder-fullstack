import { useId, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { getOwnCompany, updateOwnCompany } from '../../data/apiClient.js'
import UserAvatar from '../../components/UserAvatar.jsx'
import useCurrentUser from '../../hooks/useCurrentUser.js'
import { profileText } from '../../utils/profileText.js'
import './employer-profile.css'

const fields = [
  { name: 'company_name', label: 'Tên công ty', required: true, min: 2, max: 100, autoComplete: 'organization', plainText: true },
  { name: 'website', label: 'Website', inputMode: 'url', max: 2048, placeholder: 'https://congty.vn' },
  { name: 'address', label: 'Địa chỉ công ty', required: true, min: 2, max: 100, autoComplete: 'street-address', plainText: true },
  { name: 'logo', label: 'Đường dẫn logo', inputMode: 'url', max: 2048, placeholder: 'https://congty.vn/logo.png' },
  { name: 'description', label: 'Giới thiệu công ty', max: 500, multiline: true, plainText: true, wide: true },
]

function valueOf(record, field) {
  return field.plainText ? profileText(record[field.name]) : String(record[field.name] ?? '')
}

function externalWebsite(value) {
  if (!/^https?:\/\//i.test(value)) return ''
  try {
    const url = new URL(value)
    return url.hostname && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function ProfileField({ id, field, value, editing, onChange }) {
  if (!editing) {
    const url = field.name === 'website' ? externalWebsite(value) : ''
    return (
      <div className={field.wide ? 'employer-profile__field--wide' : ''}>
        <dt>{field.label}</dt>
        <dd className={!value ? 'employer-profile__empty-value' : undefined}>
          {url ? <a href={url} target="_blank" rel="noopener noreferrer">{value}</a> : value || 'Chưa cập nhật'}
        </dd>
      </div>
    )
  }

  const attributes = {
    id,
    name: field.name,
    value,
    onChange,
    required: field.required,
    maxLength: field.max,
    minLength: field.min,
    placeholder: field.placeholder,
  }

  return (
    <div className={field.wide ? 'employer-profile__field--wide' : ''}>
      <label htmlFor={id}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
      {field.multiline ? (
        <>
          <textarea {...attributes} rows={5} aria-describedby={`${id}-count`} />
          <small className="employer-profile__count" id={`${id}-count`}>{value.length}/{field.max}</small>
        </>
      ) : <input {...attributes} inputMode={field.inputMode} autoComplete={field.autoComplete} />}
    </div>
  )
}

function ProfileState({ title, message, children, error = false }) {
  return (
    <section className="employer-profile__state" role={error ? 'alert' : undefined}>
      <h2>{title}</h2>
      {message && <p>{message}</p>}
      {children}
    </section>
  )
}

export default function EmployerProfile() {
  const { profile } = useCurrentUser()
  const queryClient = useQueryClient()
  const uid = useId()
  const originalFields = useRef({})
  const queryKey = ['employer', 'company', profile?.id]
  const profileQuery = useQuery({
    queryKey,
    queryFn: getOwnCompany,
    retry: false,
  })
  const [draft, setDraft] = useState(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const record = profileQuery.data
  const editing = draft !== null

  function startEditing() {
    setFeedback(null)
    originalFields.current = Object.fromEntries(fields.map((field) => [field.name, valueOf(record, field)]))
    setDraft(originalFields.current)
  }

  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const changes = {}
    for (const field of fields) {
      const value = draft[field.name].trim()
      if (value === originalFields.current[field.name]) continue
      const input = form.elements.namedItem(field.name)
      if (field.required && value.length < (field.min ?? 1)) {
        input.setCustomValidity(`Vui lòng nhập ${field.label.toLowerCase()}${field.min ? ` (tối thiểu ${field.min} ký tự)` : ''}.`)
      } else if (field.inputMode === 'url' && value && !externalWebsite(value)) {
        input.setCustomValidity('Nhập đường dẫn bắt đầu bằng https:// hoặc http://.')
      }
      if (!input.reportValidity()) return
      changes[field.name] = value
    }
    if (!Object.keys(changes).length) {
      setDraft(null)
      return
    }
    setFeedback(null)
    setSaving(true)
    try {
      const saved = await updateOwnCompany(changes)
      queryClient.setQueryData(queryKey, saved)
      void queryClient.invalidateQueries({ queryKey: ['company', 'public', saved._id] })
      setFeedback({ text: 'Đã lưu hồ sơ công ty.' })
      setDraft(null)
    } catch (error) {
      setFeedback({ error: true, text: error.message || 'Không thể lưu thay đổi. Vui lòng thử lại.' })
    } finally {
      setSaving(false)
    }
  }

  if (profileQuery.isPending) {
    return <div className="employer-profile" role="status"><ProfileState title="Đang tải hồ sơ…" /></div>
  }
  if (!record) {
    const missingCompany = profileQuery.error?.status === 404
    return (
      <div className="employer-profile">
        {missingCompany ? (
          <ProfileState title="Chưa có hồ sơ công ty" message="Đăng ký thông tin doanh nghiệp để quản lý tin tuyển dụng.">
            <Link className="employer-profile__button is-primary" to="/employer/company-registration"><Icon>add</Icon>Đăng ký công ty</Link>
          </ProfileState>
        ) : (
          <ProfileState error title="Không tải được hồ sơ" message={profileQuery.error?.message}>
            <button className="employer-profile__button" type="button" onClick={() => void profileQuery.refetch()} disabled={profileQuery.isFetching}>Thử lại</button>
          </ProfileState>
        )}
      </div>
    )
  }

  const name = profileText(record.company_name) || 'Công ty'
  const verified = record.verified === true

  return (
    <div className="employer-profile">
      <section className="employer-profile__identity" aria-label="Doanh nghiệp">
        <UserAvatar key={record.logo} src={record.logo} name={name} className="employer-profile__avatar is-company" imageClassName="object-contain" />
        <div className="employer-profile__name">
          <h2>{name}</h2>
          <span className={`employer-profile__status${verified ? ' is-verified' : ''}`}>
            <Icon>{verified ? 'verified' : 'schedule'}</Icon>
            {verified ? 'Đã xác minh' : 'Chưa xác minh'}
          </span>
        </div>
        {verified && record._id && (
          <Link className="employer-profile__button" to={`/companies/${encodeURIComponent(record._id)}`} target="_blank" rel="noopener noreferrer"><Icon>open_in_new</Icon>Trang công khai</Link>
        )}
      </section>

      <section className="employer-profile__details" aria-labelledby={`${uid}-title`}>
        <header className="employer-profile__details-header">
          <h2 id={`${uid}-title`}>{editing ? 'Chỉnh sửa hồ sơ' : 'Thông tin doanh nghiệp'}</h2>
          {!editing && (
            <button className="employer-profile__button is-primary" type="button" onClick={startEditing} disabled={saving}>
              <Icon>edit</Icon>Chỉnh sửa
            </button>
          )}
        </header>

        {feedback && (
          <p className={`employer-profile__feedback${feedback.error ? ' is-error' : ''}`} role={feedback.error ? 'alert' : 'status'}>
            {feedback.text}
          </p>
        )}

        {editing ? (
          <form onSubmit={save}>
            <fieldset className="employer-profile__fields" disabled={saving}>
              {fields.map((field) => (
                <ProfileField
                  key={field.name}
                  id={`${uid}-${field.name}`}
                  field={field}
                  value={draft[field.name]}
                  editing
                  onChange={(event) => {
                    const { value } = event.currentTarget
                    event.currentTarget.setCustomValidity('')
                    setDraft((current) => ({ ...current, [field.name]: value }))
                  }}
                />
              ))}
            </fieldset>
            <footer className="employer-profile__actions">
              <button className="employer-profile__button" type="button" disabled={saving} onClick={() => { setDraft(null); setFeedback(null) }}>Hủy</button>
              <button className="employer-profile__button is-primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</button>
            </footer>
          </form>
        ) : (
          <dl className="employer-profile__fields">
            {fields.map((field) => (
              <ProfileField
                key={field.name}
                field={field.name === 'logo' ? { ...field, label: 'Logo công ty' } : field}
                value={field.name === 'logo' && record.logo ? 'Đã cập nhật' : valueOf(record, field)}
              />
            ))}
          </dl>
        )}
      </section>
    </div>
  )
}
