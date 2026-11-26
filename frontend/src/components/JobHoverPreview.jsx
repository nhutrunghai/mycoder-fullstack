import { useCallback, useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { loadJobDetail } from '../data/apiClient.js'
import { queryKeys } from '../lib/queryKeys.js'
import UserAvatar from './UserAvatar.jsx'

function PreviewList({ title, icon, items, fallback }) {
  const values = (items || []).filter(Boolean).slice(0, 5)

  return (
    <section className="mt-5">
      <h3 className="flex items-center gap-2 border-l-2 border-blue-600 pl-2 text-sm font-bold text-slate-800">
        <span className="material-symbols-outlined !text-[18px] text-blue-600" aria-hidden="true">{icon}</span>
        {title}
      </h3>
      <ul className="mt-2 space-y-1.5 pl-5 text-[13px] leading-5 text-slate-600">
        {(values.length ? values : [fallback]).map((item, index) => (
          <li key={`${title}-${index}`} className="list-disc">{item}</li>
        ))}
      </ul>
    </section>
  )
}

function PreviewMeta({ icon, value }) {
  if (!value) return null

  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-md bg-slate-100 px-2.5 py-1.5 text-xs font-semibold text-slate-600">
      <span className="material-symbols-outlined !text-[16px] text-slate-500" aria-hidden="true">{icon}</span>
      <span className="truncate">{value}</span>
    </span>
  )
}

export default function JobHoverPreview({ job, className = '', asCard = false, children }) {
  const detailUrl = `/job-detail/${job.id}`
  const tooltipId = `job-preview-${job.id}`
  const triggerRef = useRef(null)
  const previewRef = useRef(null)
  const openTimerRef = useRef(null)
  const closeTimerRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const [position, setPosition] = useState({ left: 16, top: 16, width: 480, maxHeight: 580, side: 'right' })

  const { data: detail, isLoading, isError } = useQuery({
    queryKey: queryKeys.jobs.detail(job.id),
    queryFn: () => loadJobDetail(job.id),
    enabled: isOpen && Boolean(job.id),
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
  })

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current
    if (!trigger) return

    const rect = trigger.getBoundingClientRect()
    const viewportPadding = 16
    const gap = 12
    const width = Math.min(480, window.innerWidth - viewportPadding * 2)
    const maxHeight = Math.min(580, window.innerHeight - viewportPadding * 2)
    const rightSpace = window.innerWidth - rect.right - viewportPadding
    const leftSpace = rect.left - viewportPadding
    const side = rightSpace >= width + gap
      ? 'right'
      : leftSpace >= width + gap
        ? 'left'
        : rightSpace >= leftSpace ? 'right' : 'left'
    const preferredLeft = side === 'right' ? rect.right + gap : rect.left - width - gap
    const left = Math.min(
      Math.max(viewportPadding, preferredLeft),
      Math.max(viewportPadding, window.innerWidth - width - viewportPadding),
    )
    const top = Math.min(
      Math.max(viewportPadding, rect.top - 16),
      Math.max(viewportPadding, window.innerHeight - maxHeight - viewportPadding),
    )

    setPosition({ left, top, width, maxHeight, side })
  }, [])

  const clearTimers = useCallback(() => {
    if (openTimerRef.current) window.clearTimeout(openTimerRef.current)
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
  }, [])

  const openPreview = useCallback((delay = 140) => {
    if (!window.matchMedia('(min-width: 1024px)').matches) return

    clearTimers()
    if (delay === 0) {
      updatePosition()
      setIsOpen(true)
      return
    }

    openTimerRef.current = window.setTimeout(() => {
      updatePosition()
      setIsOpen(true)
    }, delay)
  }, [clearTimers, updatePosition])

  const closePreview = useCallback(() => {
    clearTimers()
    closeTimerRef.current = window.setTimeout(() => setIsOpen(false), 180)
  }, [clearTimers])

  const isWithinPreview = (target) => (
    target instanceof Node &&
    (triggerRef.current?.contains(target) || previewRef.current?.contains(target))
  )

  useEffect(() => () => clearTimers(), [clearTimers])

  useEffect(() => {
    if (!isOpen) return undefined

    const reposition = () => updatePosition()
    window.addEventListener('resize', reposition)
    window.addEventListener('scroll', reposition, true)
    return () => {
      window.removeEventListener('resize', reposition)
      window.removeEventListener('scroll', reposition, true)
    }
  }, [isOpen, updatePosition])

  const previewJob = detail || job
  const responsibilities = detail?.responsibilities || []
  const requirements = detail?.requirements || detail?.requirementsList || []
  const tags = (previewJob.tags || previewJob.skills || []).filter(Boolean).slice(0, 6)
  const summary = previewJob.summary || previewJob.requirements || 'Thông tin công việc đang được cập nhật.'

  const preview = isOpen ? (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none fixed z-[101] h-3 w-3 rotate-45 border-b border-r border-slate-200 bg-white"
        style={{
          left: position.side === 'right' ? position.left - 6 : position.left + position.width - 6,
          top: position.top + 34,
        }}
      />
      <section
        ref={previewRef}
        id={tooltipId}
        role="dialog"
        aria-label={`Xem nhanh ${previewJob.title}`}
        onMouseEnter={() => {
          if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
        }}
        onMouseLeave={closePreview}
        onFocus={() => {
          if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
        }}
        onBlur={(event) => {
          if (!isWithinPreview(event.relatedTarget)) closePreview()
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setIsOpen(false)
            triggerRef.current?.querySelector('a')?.focus()
          }
        }}
        className="fixed z-[100] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left shadow-[0_24px_64px_-20px_rgba(15,23,42,0.45)]"
        style={{
          left: position.left,
          top: position.top,
          width: position.width,
          maxHeight: position.maxHeight,
        }}
      >
        <div className="min-h-0 overflow-y-auto px-5 pb-5 pt-5">
          <div className="flex items-start gap-3">
            <UserAvatar
              src={previewJob.avatar}
              name={previewJob.company}
              className="h-12 w-12 rounded-lg border border-slate-200 bg-white"
              textClassName="text-sm"
            />
            <div className="min-w-0 flex-1">
              <h2 className="text-base font-bold leading-6 text-slate-900">{previewJob.title}</h2>
              <p className="mt-1 truncate text-sm font-medium text-slate-600">{previewJob.company}</p>
            </div>
            <strong className="max-w-36 shrink-0 text-right text-sm leading-5 text-emerald-700">
              {previewJob.salary}
            </strong>
          </div>

          <div className="mt-4 flex flex-wrap gap-2 border-b border-slate-200 pb-4">
            <PreviewMeta icon="location_on" value={previewJob.location} />
            <PreviewMeta icon="workspace_premium" value={previewJob.level || previewJob.experience} />
            <PreviewMeta icon="schedule" value={previewJob.deadline} />
            <PreviewMeta icon="work_history" value={previewJob.workMode} />
          </div>

          {isLoading && (
            <div className="mt-5 space-y-3" aria-live="polite">
              <div className="h-3 w-4/5 animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
              <div className="h-3 w-3/4 animate-pulse rounded bg-slate-100" />
            </div>
          )}

          {!isLoading && (
            <>
              <PreviewList
                title="Mô tả công việc"
                icon="description"
                items={responsibilities}
                fallback={summary}
              />
              <PreviewList
                title="Yêu cầu ứng viên"
                icon="person_search"
                items={requirements}
                fallback={previewJob.requirements || 'Đang cập nhật yêu cầu.'}
              />
            </>
          )}

          {isError && (
            <p className="mt-4 rounded-md bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              Không tải được chi tiết mới nhất. Đang hiển thị thông tin tóm tắt.
            </p>
          )}

          {tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {tags.map((tag) => (
                <span key={tag} className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2 border-t border-slate-200 bg-white p-4">
          <Link
            to={detailUrl}
            className="inline-flex min-h-11 basis-1/3 items-center justify-center rounded-lg border border-blue-700 px-3 text-sm font-bold text-blue-700 transition hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Xem chi tiết
          </Link>
          <Link
            to={detailUrl}
            className="inline-flex min-h-11 basis-2/3 items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-3 text-sm font-bold text-white transition hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700"
          >
            Ứng tuyển ngay
            <span className="material-symbols-outlined !text-[17px]" aria-hidden="true">arrow_forward</span>
          </Link>
        </div>
      </section>
    </>
  ) : null

  return (
    <>
      <div
        ref={triggerRef}
        className={asCard ? `block ${className}` : `relative mb-3 inline-block max-w-full ${className}`}
        onMouseEnter={() => openPreview()}
        onMouseLeave={closePreview}
        onFocus={() => openPreview(0)}
        onBlur={(event) => {
          if (!isWithinPreview(event.relatedTarget)) closePreview()
        }}
      >
        {asCard ? children : (
          <Link
            to={detailUrl}
            aria-controls={tooltipId}
            aria-expanded={isOpen}
            className="block max-w-full text-[17px] font-bold text-[#0b7cff] transition-colors hover:text-blue-700 focus:text-blue-700 focus:outline-none"
          >
            {job.title}
          </Link>
        )}
      </div>
      {typeof document !== 'undefined' && preview ? createPortal(preview, document.body) : null}
    </>
  )
}
