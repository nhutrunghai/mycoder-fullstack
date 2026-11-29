import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getMyProfileDetail, getPublicProfile, updateMyAvatar } from '../api/userService.js'
import UserAccountLayout from '../components/layout/UserAccountLayout.jsx'
import Toast from '../components/Toast.jsx'
import UserAvatar from '../components/UserAvatar.jsx'

function formatDate(value) {
  if (!value) return '--'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '--'

  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export default function UserPublicProfile() {
  const { id } = useParams()
  const isOwnProfile = !id
  const [profile, setProfile] = useState(null)
  const [loadingKey, setLoadingKey] = useState(id || 'me')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [toast, setToast] = useState(null)
  const loading = loadingKey === (id || 'me')

  useEffect(() => {
    let active = true
    const currentKey = id || 'me'

    Promise.resolve()
      .then(() => {
        if (active) {
          setLoadingKey(currentKey)
          setProfile(null)
        }
        return isOwnProfile ? getMyProfileDetail() : getPublicProfile(id)
      })
      .then((data) => {
        if (active) setProfile(data)
      })
      .catch((error) => {
        if (active) {
          setProfile(null)
          setToast({ type: 'error', message: error.message || 'Không thể tải hồ sơ.' })
        }
      })
      .finally(() => {
        if (active) setLoadingKey('')
      })

    return () => {
      active = false
    }
  }, [id, isOwnProfile])

  const displayName = profile?.fullName || profile?.username || 'Người dùng MYCODER'
  const handle = profile?.username ? `@${profile.username}` : '@mycoder-user'
  const visibleSkills = useMemo(() => (Array.isArray(profile?.skills) ? profile.skills.filter(Boolean) : []), [profile])

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file || !isOwnProfile) return
    if (!file.type.startsWith('image/')) {
      setToast({ type: 'error', message: 'Vui lòng chọn file ảnh hợp lệ.' })
      return
    }

    setUploadingAvatar(true)
    try {
      const updated = await updateMyAvatar(file)
      setProfile(updated)
      setToast({ type: 'success', message: 'Đã cập nhật avatar.' })
    } catch (error) {
      setToast({ type: 'error', message: error.message || 'Không thể cập nhật avatar.' })
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <UserAccountLayout activeAccountPath={isOwnProfile ? '/user/profile' : ''}>
      <Toast toast={toast} onClose={() => setToast(null)} />
      <main className="mx-auto max-w-[1120px] px-4 py-7 md:px-6">
        <header className="mb-5 flex items-center gap-3">
          <Link to="/" className="rounded-lg p-2 text-slate-600 transition hover:bg-white hover:text-slate-900">
            <span className="material-symbols-outlined !text-[20px]">arrow_back</span>
          </Link>
          <div>
            <h1 className="text-[28px] font-extrabold tracking-tight text-slate-900">{isOwnProfile ? 'Hồ sơ của tôi' : 'Hồ sơ ứng viên'}</h1>
            <p className="mt-1 text-sm text-slate-500">Thông tin cá nhân, giới thiệu và kỹ năng nghề nghiệp.</p>
          </div>
        </header>

        {loading ? (
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
            Đang tải hồ sơ...
          </section>
        ) : profile ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
            <aside className="space-y-5">
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="h-24 bg-slate-100" />
                <div className="-mt-12 px-6 pb-6">
                  <div className="relative w-fit">
                    <UserAvatar src={profile.avatar} name={displayName} className="h-24 w-24 border-4 border-white" textClassName="text-3xl" />
                    {isOwnProfile ? (
                      <label
                        className={`absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-blue-600 text-white transition hover:bg-blue-700 ${
                          uploadingAvatar ? 'pointer-events-none opacity-70' : ''
                        }`}
                        title="Thay ảnh đại diện"
                      >
                        <span className="material-symbols-outlined text-[15px]">{uploadingAvatar ? 'progress_activity' : 'photo_camera'}</span>
                        <input type="file" accept="image/*" aria-label="Thay ảnh đại diện" className="hidden" onChange={handleAvatarChange} disabled={uploadingAvatar} />
                      </label>
                    ) : null}
                  </div>
                  <div className="mt-4">
                    <h2 className="break-words text-2xl font-bold text-slate-900">{displayName}</h2>
                    <p className="mt-1 text-sm text-slate-600">{handle}</p>
                  </div>
                  {isOwnProfile && uploadingAvatar ? (
                    <p className="mt-2 text-[13px] text-slate-500" role="status">Đang tải ảnh lên...</p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
                    <span className="text-slate-500">Ứng viên</span>
                    {isOwnProfile ? (
                      <span className={`border-l border-slate-200 pl-3 ${profile.is_verified ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {profile.is_verified ? 'Email đã xác minh' : 'Email chưa xác minh'}
                      </span>
                    ) : null}
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-slate-200 bg-white p-5">
                <h3 className="text-base font-bold text-slate-900">Liên hệ</h3>
                <dl className="mt-4 space-y-3.5 text-sm">
                  <div>
                    <dt className="text-[13px] font-medium text-slate-500">Email</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{isOwnProfile ? profile.email || '--' : 'Ẩn công khai'}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] font-medium text-slate-500">Số điện thoại</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{isOwnProfile ? profile.phone || '--' : 'Ẩn công khai'}</dd>
                  </div>
                  <div>
                    <dt className="text-[13px] font-medium text-slate-500">Ngày tham gia</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{formatDate(profile.created_at)}</dd>
                  </div>
                </dl>
              </section>
            </aside>

            <section className="space-y-5">
              <article className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">Giới thiệu</h3>
                    <p className="mt-1 text-sm text-slate-500">Thông tin giới thiệu và nơi bạn đang sinh sống.</p>
                  </div>
                  {isOwnProfile ? (
                    <Link to="/user/profile/edit" className="inline-flex h-10 items-center justify-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white transition hover:bg-blue-700">
                      Cập nhật hồ sơ
                    </Link>
                  ) : null}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-5 border-t border-slate-200 pt-5 md:grid-cols-2 md:gap-0">
                  <div className="md:pr-6">
                    <p className="text-[13px] font-semibold text-slate-600">Giới thiệu bản thân</p>
                    <p className="mt-2 text-sm leading-6 text-slate-800">{profile.bio || 'Chưa cập nhật giới thiệu.'}</p>
                  </div>
                  <div className="border-t border-slate-200 pt-5 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                    <p className="text-[13px] font-semibold text-slate-600">Địa chỉ</p>
                    <p className="mt-2 text-sm leading-6 text-slate-800">{profile.address || 'Chưa cập nhật địa chỉ.'}</p>
                  </div>
                </div>
              </article>

              <article className="rounded-xl border border-slate-200 bg-white p-6">
                <h3 className="text-lg font-bold text-slate-900">Kỹ năng</h3>
                <div className="mt-4 flex flex-wrap gap-2">
                  {visibleSkills.length ? (
                    visibleSkills.map((skill) => (
                      <span key={skill} className="rounded-md border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700">
                        {skill}
                      </span>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">Chưa cập nhật kỹ năng.</span>
                  )}
                </div>
              </article>
            </section>
          </div>
        ) : (
          <section className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm font-semibold text-slate-500">
            Không tìm thấy hồ sơ.
          </section>
        )}
      </main>
    </UserAccountLayout>
  )
}
