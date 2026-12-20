import { useEffect, useMemo, useRef, useState } from 'react'
import DashboardSidebar from '../components/DashboardSidebar.jsx'
import CandidateDashboardHeader from '../components/CandidateDashboardHeader.jsx'
import useDashboardTheme from '../hooks/useDashboardTheme.js'
import Toast from '../components/Toast.jsx'
import {
  deleteUserUploadedCv,
  loadUserResumeLibrary,
  setUserDefaultResume,
  uploadUserResume,
} from '../data/apiClient.js'
import { toSafeResourceUrl } from '../utils/safeUrl.js'
import './uploaded-cvs.css'

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Dung lượng chưa có'
  if (bytes === 0) return '0 B'
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateTime(value) {
  if (!value) return 'Chưa cập nhật'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Chưa cập nhật'
  return date.toLocaleDateString('vi-VN')
}

function getStatusLabel(status) {
  switch (status) {
    case 'active':
      return 'Hoạt động'
    case 'archived':
      return 'Đã lưu trữ'
    default:
      return status || 'Chưa cập nhật'
  }
}

function CvFilterSelect({ id, label, value, options, onChange, className = '' }) {
  const rootRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const selectedLabel = options.find((option) => option.value === value)?.label || options[0]?.label

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOnPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false)
    }
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOnPointerDown)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnPointerDown)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [isOpen])

  return (
    <div ref={rootRef} className={`uploaded-cvs-select ${className}`.trim()}>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-label={label}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={`${id}-options`}
        onClick={() => setIsOpen((open) => !open)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            setIsOpen(true)
          }
        }}
      >
        <span>{label}</span>
        <strong>{selectedLabel}</strong>
        <span className="material-symbols-outlined uploaded-cvs-select-chevron" aria-hidden="true">expand_more</span>
      </button>
      {isOpen && (
        <ul id={`${id}-options`} className="uploaded-cvs-select-menu" role="listbox" aria-label={label}>
          {options.map((option) => (
            <li key={option.value} role="option" aria-selected={option.value === value}>
              <button
                type="button"
                onClick={() => {
                  onChange(option.value)
                  setIsOpen(false)
                }}
              >
                <span>{option.label}</span>
                {option.value === value && <span className="material-symbols-outlined" aria-hidden="true">check</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function UploadedCvs() {
  const [darkMode, setDarkMode] = useDashboardTheme()
  const [cvs, setCvs] = useState([])
  const [maxCvCount, setMaxCvCount] = useState(5)
  const [totalSizeBytes, setTotalSizeBytes] = useState(null)
  const [fileSizeKnownCount, setFileSizeKnownCount] = useState(null)
  const [keyword, setKeyword] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortBy, setSortBy] = useState('newest')
  const [viewMode, setViewMode] = useState('list')
  const [isDragging, setIsDragging] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [settingDefaultId, setSettingDefaultId] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [previewCv, setPreviewCv] = useState(null)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [uploadTitle, setUploadTitle] = useState('')
  const [uploadFile, setUploadFile] = useState(null)
  const [uploadPreviewUrl, setUploadPreviewUrl] = useState('')
  const [uploadIsDefault, setUploadIsDefault] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [isUploading, setIsUploading] = useState(false)
  const [toast, setToast] = useState(null)

  const loadData = async () => {
    setIsLoading(true)
    setError('')
    try {
      const data = await loadUserResumeLibrary({ throwOnError: true })
      setCvs(data.resumes || [])
      setMaxCvCount(data.maxCount || 5)
      setTotalSizeBytes(data.totalSizeBytes)
      setFileSizeKnownCount(data.fileSizeKnownCount)
    } catch (loadError) {
      setError(loadError.message || 'Không thể tải danh sách CV.')
      setCvs([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    return () => {
      if (uploadPreviewUrl) {
        URL.revokeObjectURL(uploadPreviewUrl)
      }
    }
  }, [uploadPreviewUrl])

  const filteredCvs = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return cvs
      .filter((item) => (!q || item.title.toLowerCase().includes(q)) &&
        (statusFilter === 'all' || (statusFilter === 'default' ? item.isDefault : item.status === statusFilter)))
      .sort((a, b) => {
        if (sortBy === 'name') return a.title.localeCompare(b.title, 'vi')
        const difference = (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0)
        return sortBy === 'oldest' ? difference : -difference
      })
  }, [cvs, keyword, statusFilter, sortBy])

  const handleDelete = async (cv) => {
    setDeletingId(cv.id)
    setError('')
    try {
      await deleteUserUploadedCv(cv.id)
      await loadData()
      setDeleteTarget(null)
      setToast({ type: 'success', message: 'Xóa CV thành công.' })
    } catch (deleteError) {
      const message = deleteError.message || 'Không thể xóa CV.'
      setError(message)
      setToast({ type: 'error', message })
    } finally {
      setDeletingId('')
    }
  }

  const handleSetDefault = async (cv) => {
    setSettingDefaultId(cv.id)
    setError('')
    try {
      await setUserDefaultResume(cv.id)
      await loadData()
      setToast({ type: 'success', message: 'Đã đặt CV mặc định.' })
    } catch (defaultError) {
      const message = defaultError.message || 'Không thể đặt CV mặc định.'
      setError(message)
      setToast({ type: 'error', message })
    } finally {
      setSettingDefaultId('')
    }
  }

  const openUpload = () => {
    if (cvs.length >= maxCvCount) {
      setToast({ type: 'error', message: `Bạn đã đạt giới hạn ${maxCvCount} CV. Hãy xóa một CV trước khi tải thêm.` })
      return
    }
    setUploadOpen(true)
  }

  const resetUploadForm = () => {
    if (uploadPreviewUrl) {
      URL.revokeObjectURL(uploadPreviewUrl)
    }
    setUploadTitle('')
    setUploadFile(null)
    setUploadPreviewUrl('')
    setUploadIsDefault(false)
    setUploadProgress(0)
  }

  const closeUploadModal = () => {
    if (isUploading) return
    setUploadOpen(false)
    resetUploadForm()
  }

  const selectUploadFile = (file) => {
    if (uploadPreviewUrl) {
      URL.revokeObjectURL(uploadPreviewUrl)
    }
    setUploadFile(file)
    setUploadProgress(0)

    if (!file) {
      setUploadPreviewUrl('')
      return
    }

    setUploadPreviewUrl(URL.createObjectURL(file))
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.[^.]+$/, ''))
    }
  }

  const handleSelectUploadFile = (event) => selectUploadFile(event.target.files?.[0] || null)

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      if (cvs.length >= maxCvCount) {
        setToast({ type: 'error', message: `Bạn đã đạt giới hạn ${maxCvCount} CV. Hãy xóa một CV trước khi tải thêm.` })
        return
      }
      if (!/\.(pdf|docx?)$/i.test(file.name)) {
        setToast({ type: 'error', message: 'Chỉ hỗ trợ file PDF, DOC hoặc DOCX.' })
        return
      }
      selectUploadFile(file)
      setUploadOpen(true)
    }
  }

  const handleUpload = async (event) => {
    event.preventDefault()
    if (cvs.length >= maxCvCount) {
      setToast({ type: 'error', message: `Bạn chỉ có thể lưu tối đa ${maxCvCount} CV.` })
      return
    }
    setIsUploading(true)
    setError('')
    setUploadProgress(0)

    try {
      const createdCv = await uploadUserResume({
        title: uploadTitle,
        file: uploadFile,
        isDefault: uploadIsDefault,
        onProgress: setUploadProgress,
      })
      if (createdCv) await loadData()
      setToast({ type: 'success', message: 'Upload CV thành công.' })
      setUploadOpen(false)
      resetUploadForm()
    } catch (uploadError) {
      setToast({ type: 'error', message: uploadError.message || 'Không thể upload CV.' })
    } finally {
      setIsUploading(false)
    }
  }

  return (
    <div className={`candidate-dashboard-shell candidate-dashboard-page uploaded-cvs-shell${darkMode ? ' candidate-dashboard-shell--dark' : ''}`}>
      <DashboardSidebar activeKey="uploaded-cvs" />
      <main className="candidate-dashboard-main">
        <CandidateDashboardHeader title="CV đã tải lên" subtitle="Quản lý hồ sơ CV của bạn" darkMode={darkMode} onToggleTheme={() => setDarkMode((current) => !current)} />

        <div className="uploaded-cvs-content">
          <div className="uploaded-cvs-library-heading">
            <h2>Thư viện CV</h2>
            <div className="uploaded-cvs-header-actions">
              <div className="uploaded-cvs-count">
                <span>Đã tải: <strong>{isLoading ? '...' : cvs.length} / {maxCvCount} CV</strong></span>
                <span className="uploaded-cvs-count-track" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (cvs.length / maxCvCount) * 100)}%` }} />
                </span>
                <span className="uploaded-cvs-count-remaining">Còn lại {Math.max(0, maxCvCount - cvs.length)} lượt</span>
              </div>
              <button type="button" className="uploaded-cvs-primary" onClick={openUpload} disabled={isLoading || cvs.length >= maxCvCount}>
                <span className="material-symbols-outlined" aria-hidden="true">upload</span>
                Tải CV mới
              </button>
            </div>
          </div>
          <div className="uploaded-cvs-toolbar">
            <div className="uploaded-cvs-filters">
              <label className="uploaded-cvs-search">
                <span className="sr-only">Tìm theo tên CV</span>
                <span className="material-symbols-outlined" aria-hidden="true">search</span>
                <input type="search" placeholder="Tìm kiếm theo tên CV..." value={keyword} onChange={(event) => setKeyword(event.target.value)} />
              </label>
              <CvFilterSelect
                id="uploaded-cvs-status"
                label="Trạng thái:"
                value={statusFilter}
                onChange={setStatusFilter}
                className="uploaded-cvs-select--status"
                options={[
                  { value: 'all', label: 'Tất cả' },
                  { value: 'active', label: 'Hoạt động' },
                  { value: 'default', label: 'Mặc định' },
                ]}
              />
              <CvFilterSelect
                id="uploaded-cvs-sort"
                label="Sắp xếp:"
                value={sortBy}
                onChange={setSortBy}
                className="uploaded-cvs-select--sort"
                options={[
                  { value: 'newest', label: 'Mới nhất' },
                  { value: 'oldest', label: 'Cũ nhất' },
                  { value: 'name', label: 'Tên A-Z' },
                ]}
              />
            </div>
            <div className="uploaded-cvs-toolbar-tools">
              <div className="uploaded-cvs-view" role="group" aria-label="Kiểu hiển thị CV">
                <button type="button" className={viewMode === 'list' ? 'is-active' : ''} aria-label="Dạng danh sách" aria-pressed={viewMode === 'list'} onClick={() => setViewMode('list')} title="Dạng danh sách">
                  <span className="material-symbols-outlined" aria-hidden="true">format_list_bulleted</span>
                </button>
                <button type="button" className={viewMode === 'grid' ? 'is-active' : ''} aria-label="Dạng lưới" aria-pressed={viewMode === 'grid'} onClick={() => setViewMode('grid')} title="Dạng lưới">
                  <span className="material-symbols-outlined" aria-hidden="true">grid_view</span>
                </button>
              </div>
              <div className="uploaded-cvs-storage">
                <span className="material-symbols-outlined" aria-hidden="true">database</span>
                <span>
                  Dung lượng: <strong>{totalSizeBytes === null ? 'Chưa có dữ liệu' : formatFileSize(totalSizeBytes)}</strong>
                  {fileSizeKnownCount !== null && fileSizeKnownCount < cvs.length && (
                    <small>{cvs.length - fileSizeKnownCount} CV cũ chưa có thông tin dung lượng</small>
                  )}
                </span>
              </div>
            </div>
          </div>

          {error && <div className="uploaded-cvs-error" role="alert">{error}</div>}
          {isLoading ? (
            <div className="uploaded-cvs-empty" role="status">Đang tải danh sách CV...</div>
          ) : filteredCvs.length ? (
            <div className={`uploaded-cvs-list ${viewMode === 'grid' ? 'uploaded-cvs-list--grid' : ''}`}>
              {filteredCvs.map((cv) => {
                const safeUrl = toSafeResourceUrl(cv.cvUrl)
                return (
                  <article key={cv.id} className="uploaded-cvs-item">
                    <div className="uploaded-cvs-document" aria-hidden="true">
                      <span className="uploaded-cvs-document-sheet">
                        <span className="uploaded-cvs-document-type">{cv.fileType === 'CV' ? 'CV' : cv.fileType}</span>
                        <span className="uploaded-cvs-document-line" />
                        <span className="uploaded-cvs-document-line" />
                        <span className="uploaded-cvs-document-line uploaded-cvs-document-line--short" />
                      </span>
                    </div>
                    <div className="uploaded-cvs-details">
                      <div className="uploaded-cvs-name">
                        <h2 title={cv.title}>{cv.title}</h2>
                        {cv.isDefault && <span className="uploaded-cvs-badge uploaded-cvs-badge--default">Mặc định</span>}
                        <span className="uploaded-cvs-badge uploaded-cvs-badge--active">{getStatusLabel(cv.status)}</span>
                      </div>
                      <div className="uploaded-cvs-meta">
                        <span>Định dạng: <strong>{cv.fileType}</strong></span>
                        <span>Dung lượng: <strong>{formatFileSize(cv.fileSizeBytes)}</strong></span>
                        <span>Ngày tải: <strong>{formatDateTime(cv.createdAt)}</strong></span>
                        <span>Cập nhật: <strong>{formatDateTime(cv.updatedAt)}</strong></span>
                        <span>Đã dùng ứng tuyển: <strong>{cv.usedInApplications} công việc</strong></span>
                      </div>
                    </div>
                    <div className="uploaded-cvs-item-actions">
                      <button type="button" disabled={!safeUrl} onClick={() => setPreviewCv(cv)} title="Xem trực tiếp" aria-label={`Xem ${cv.title}`}>
                        <span className="material-symbols-outlined" aria-hidden="true">visibility</span><span>Xem trực tiếp</span>
                      </button>
                      {safeUrl && (
                        <a href={safeUrl} target="_blank" rel="noreferrer" download={cv.title} title="Tải xuống" aria-label={`Tải ${cv.title}`}>
                          <span className="material-symbols-outlined" aria-hidden="true">download</span><span>Tải xuống</span>
                        </a>
                      )}
                      <button
                        type="button"
                        className={`uploaded-cvs-default ${cv.isDefault ? 'is-default' : ''}`}
                        disabled={cv.isDefault || settingDefaultId === cv.id}
                        onClick={() => handleSetDefault(cv)}
                        title={cv.isDefault ? 'CV mặc định hiện tại' : 'Đặt làm CV mặc định'}
                      >
                        <span className="material-symbols-outlined" aria-hidden="true">{cv.isDefault ? 'check' : 'star'}</span>
                        <span>{cv.isDefault ? 'Mặc định' : settingDefaultId === cv.id ? 'Đang lưu...' : 'Đặt mặc định'}</span>
                      </button>
                      <button type="button" className="uploaded-cvs-delete" disabled={deletingId === cv.id} onClick={() => setDeleteTarget(cv)} title="Xóa CV" aria-label={`Xóa ${cv.title}`}>
                        <span className="material-symbols-outlined" aria-hidden="true">delete</span><span>{deletingId === cv.id ? 'Đang xóa...' : 'Xóa'}</span>
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          ) : !error ? (
            <div className="uploaded-cvs-empty">
              {keyword || statusFilter !== 'all' ? 'Không tìm thấy CV phù hợp. Hãy thử bộ lọc khác.' : 'Bạn chưa tải CV nào lên. Hãy thêm CV để bắt đầu ứng tuyển.'}
            </div>
          ) : null}

          <div
            className={`uploaded-cvs-dropzone ${isDragging ? 'is-dragging' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false) }}
            onDrop={handleDrop}
          >
            <span className="material-symbols-outlined" aria-hidden="true">cloud_upload</span>
            <button type="button" onClick={openUpload} disabled={cvs.length >= maxCvCount}>Kéo thả file CV vào đây hoặc nhấp để chọn file</button>
            <p>Hỗ trợ PDF, DOC, DOCX · Tối đa 64 MB mỗi file</p>
          </div>
          <aside className="uploaded-cvs-tips">
            <span className="material-symbols-outlined" aria-hidden="true">lightbulb</span>
            <div>
              <h2>Mẹo tối ưu CV ứng tuyển</h2>
              <p>Sử dụng PDF để giữ nguyên bố cục, cập nhật kinh nghiệm mới nhất và đặt tên CV rõ ràng để dễ quản lý.</p>
            </div>
          </aside>
        </div>
      </main>

      {previewCv && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 px-4 py-6 backdrop-blur-sm">
          <div className="mx-auto flex h-full max-w-5xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900">{previewCv.title}</p>
                <p className="text-xs text-slate-500">{previewCv.fileType} · Preview CV</p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={toSafeResourceUrl(previewCv.cvUrl) || undefined}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Mở tab mới
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewCv(null)}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:bg-slate-200"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
            </div>
            <iframe
              title={`Preview ${previewCv.title}`}
              src={toSafeResourceUrl(previewCv.cvUrl) || undefined}
              className="min-h-0 flex-1 border-0 bg-slate-100"
            />
          </div>
        </div>
      )}

      {uploadOpen && (
        <div className="fixed inset-0 z-[80] bg-slate-950/60 px-4 py-6 backdrop-blur-sm">
          <form onSubmit={handleUpload} className="mx-auto grid h-full max-w-6xl grid-cols-1 overflow-hidden rounded-xl bg-white shadow-2xl lg:grid-cols-[420px_1fr]">
            <div className="flex min-h-0 flex-col border-r border-slate-200">
              <div className="border-b border-slate-200 px-5 py-4">
                <h2 className="text-lg font-bold text-slate-900">Upload CV mới</h2>
                <p className="mt-1 text-sm text-slate-500">Chọn file, kiểm tra preview rồi lưu vào thư viện CV.</p>
              </div>

              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">Tên CV</span>
                  <input
                    className="mt-2 h-11 w-full rounded-lg border border-slate-200 px-3 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    value={uploadTitle}
                    onChange={(event) => setUploadTitle(event.target.value)}
                    placeholder="Ví dụ: CV Backend Node.js"
                    disabled={isUploading}
                  />
                </label>

                <label className="block">
                  <span className="text-sm font-semibold text-slate-700">File CV</span>
                    <input
                      className="mt-2 block w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 file:mr-3 file:rounded-md file:border-0 file:bg-blue-50 file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-blue-700"
                    type="file"
                    accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleSelectUploadFile}
                    disabled={isUploading}
                    />
                    {cvs.length >= maxCvCount && (
                      <span className="mt-2 block text-xs font-semibold text-rose-600">Đã đạt giới hạn {maxCvCount} CV. Xóa một CV để tải file mới.</span>
                    )}
                </label>

                <label className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                  <input
                    type="checkbox"
                    checked={uploadIsDefault}
                    onChange={(event) => setUploadIsDefault(event.target.checked)}
                    disabled={isUploading}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600"
                  />
                  <span className="text-sm font-semibold text-slate-700">Đặt làm CV mặc định</span>
                </label>

                {uploadFile && (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-400">File đã chọn</p>
                    <p className="mt-1 break-all text-sm font-semibold text-slate-700">{uploadFile.name}</p>
                    <p className="mt-1 text-sm text-slate-500">{(uploadFile.size / 1024 / 1024).toFixed(2)} MB</p>
                  </div>
                )}

                {isUploading && (
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-500">
                      <span>Đang upload</span>
                      <span>{uploadProgress}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full rounded-full bg-blue-600 transition-all" style={{ width: `${uploadProgress}%` }} />
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 p-4">
                <button
                  type="button"
                  onClick={closeUploadModal}
                  disabled={isUploading}
                  className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="h-10 rounded-lg bg-blue-600 px-4 text-sm font-bold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUploading ? 'Đang upload...' : 'Upload CV'}
                </button>
              </div>
            </div>

            <div className="flex min-h-0 flex-col bg-slate-100">
              <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
                <p className="text-sm font-bold text-slate-900">Preview file</p>
                <button
                  type="button"
                  onClick={closeUploadModal}
                  disabled={isUploading}
                  className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-600 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>
              {uploadPreviewUrl && uploadFile?.type === 'application/pdf' ? (
                <iframe
                  title="Preview CV upload"
                  src={toSafeResourceUrl(uploadPreviewUrl) || undefined}
                  className="min-h-0 flex-1 border-0 bg-white"
                />
              ) : uploadPreviewUrl ? (
                <div className="flex flex-1 items-center justify-center p-6 text-center">
                  <div className="max-w-sm">
                    <span className="material-symbols-outlined text-[44px] text-slate-400">draft</span>
                    <p className="mt-2 text-sm font-semibold text-slate-700">Đã chọn file {uploadFile?.name.split('.').pop()?.toUpperCase()}</p>
                    <p className="mt-1 text-sm text-slate-500">Trình duyệt không hỗ trợ xem trước định dạng này. File vẫn có thể tải lên bình thường.</p>
                    <a
                      href={uploadPreviewUrl}
                      download={uploadFile?.name}
                      className="mt-4 inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">download</span>
                      Mở/tải file
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center p-6 text-center">
                  <div>
                    <span className="material-symbols-outlined text-[44px] text-slate-300">description</span>
                    <p className="mt-2 text-sm font-semibold text-slate-600">Chưa chọn file CV</p>
                    <p className="mt-1 text-sm text-slate-400">PDF có thể preview trực tiếp; DOC/DOCX tùy trình duyệt hỗ trợ.</p>
                  </div>
                </div>
              )}
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 px-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-600">
                <span className="material-symbols-outlined text-[22px]">delete</span>
              </div>
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-slate-900">Xóa CV khỏi hệ thống?</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  CV <span className="font-semibold text-slate-900">"{deleteTarget.title}"</span> sẽ bị xóa khỏi thư viện của bạn. Thao tác này không thể hoàn tác.
                </p>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingId === deleteTarget.id}
                className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => handleDelete(deleteTarget)}
                disabled={deletingId === deleteTarget.id}
                className="h-10 rounded-lg bg-rose-600 px-4 text-sm font-bold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {deletingId === deleteTarget.id ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  )
}
