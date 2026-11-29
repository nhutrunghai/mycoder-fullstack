import { Link } from 'react-router-dom'
import JobHoverPreview from './JobHoverPreview.jsx'
import JobPromotionBadge from './home/JobPromotionBadge.jsx'
import { jobSearchLocations } from './jobSearchOptions.js'
import UserAvatar from './UserAvatar.jsx'
import './public-job-list-card.css'

const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })

function formatDate(value) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date)
}

export default function PublicJobListCard({
  job, isPromoted = false, isFavorite, onToggleFavorite, busy = false, showSavedDate = false,
}) {
  const detailUrl = `/job-detail/${job.id}`
  const location = jobSearchLocations.find((option) => option.value === job.location)?.label || job.location
  const facts = [...new Set([location, job.level || job.experience, job.workMode].filter(Boolean))]
  const skills = (job.skills || []).slice(0, 3).join(' · ')
  const publishedDate = formatDate(job.publishedAt)
  const savedDate = showSavedDate ? formatDate(job.savedAt) : ''
  const favoriteLabel = isFavorite ? 'Bỏ lưu việc làm' : 'Lưu việc làm'

  return (
    <article className={`public-job-list-card relative isolate rounded-lg border p-3.5 transition-colors [&>.home-promotion-badge]:-top-1 ${isPromoted ? 'border-blue-200' : 'border-slate-200'}`}>
      <Link to={detailUrl} className="absolute inset-0 z-[1] rounded-lg" tabIndex={-1} aria-hidden="true" />
      <JobPromotionBadge isPromoted={isPromoted} />
      <div className="flex gap-3 sm:gap-4">
        <UserAvatar src={job.avatar} name={job.company} className="h-20 w-20 shrink-0 !rounded-lg border border-slate-200 !bg-white sm:h-[104px] sm:w-[104px]" imageClassName="object-contain p-2" textClassName="text-lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 sm:flex-nowrap">
            <div className="min-w-0">
              <JobHoverPreview job={job} asCard className="relative z-[2] mb-1 w-fit max-w-full">
                <Link to={detailUrl} className="block text-slate-900 transition hover:text-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
                  <h3 className="line-clamp-2 break-words text-base font-bold leading-6">{job.title}</h3>
                </Link>
              </JobHoverPreview>
              <p className="truncate text-[13px] font-medium uppercase leading-5 text-slate-600" title={job.company}>
                {job.companyId && job.companyFacts?.verified
                  ? <Link to={`/companies/${job.companyId}`} className="relative z-[2] hover:text-blue-700">{job.company}</Link>
                  : job.company}
              </p>
            </div>
            <p className="shrink-0 text-right text-sm font-bold leading-6 text-blue-700">{job.salary}</p>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {facts.map((fact) => (
              <span key={fact} className="rounded-md bg-slate-100 px-2.5 py-1 text-xs leading-4 text-slate-600">{fact}</span>
            ))}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-slate-100 pt-2">
            {skills && <p className="min-w-0 flex-1 basis-full truncate text-xs text-slate-600 sm:basis-0" title={skills}>{skills}</p>}
            <div className="ml-auto flex min-w-0 items-center gap-3">
              <div className="min-w-0 text-right text-xs text-slate-600">
                {publishedDate && <p>Đăng ngày {publishedDate}</p>}
                {savedDate && <p>Đã lưu: {savedDate}</p>}
              </div>
              <button type="button" disabled={busy} onClick={() => onToggleFavorite(job.id)}
                className="public-job-list-heart relative z-[2] inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-rose-200 bg-white text-rose-600 transition hover:bg-rose-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:opacity-60"
                aria-label={`${favoriteLabel} ${job.title}`} title={favoriteLabel} aria-pressed={isFavorite}>
                <span className="material-symbols-outlined text-[20px]" style={{ fontVariationSettings: isFavorite ? "'FILL' 1" : "'FILL' 0" }} aria-hidden="true">favorite</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
