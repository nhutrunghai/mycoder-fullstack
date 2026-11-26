import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import UserAvatar from '../UserAvatar.jsx'
import JobPromotionBadge from './JobPromotionBadge.jsx'
import useActiveHomePromotions from './useActiveHomePromotions.js'
import medal from '../../assets/medal-outstanding-desktop-1x.webp'

const PAGE_SIZE = 6
const ROTATE_INTERVAL_MS = 7600
const FADE_DURATION_MS = 420
const ALLOW_PREVIEW_MOTION = import.meta.env.DEV && import.meta.env.VITE_HOME_PREVIEW_MOTION === 'true'

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

export default function HomeSponsoredJobs() {
  const { data, isPending, isError, refetch } = useActiveHomePromotions()
  const jobs = data?.jobs || []
  const pageCount = Math.ceil(jobs.length / PAGE_SIZE)
  const [page, setPage] = useState(0)
  const [isFading, setIsFading] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isVisible, setIsVisible] = useState(false)
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => !document.hidden)
  const [isReducedMotion, setIsReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const rootRef = useRef(null)
  const fadeTimeoutRef = useRef(null)
  const showPage = useCallback((nextPage) => {
    window.clearTimeout(fadeTimeoutRef.current)

    if (isReducedMotion && !ALLOW_PREVIEW_MOTION) {
      setPage(nextPage)
      return
    }

    setIsFading(true)
    fadeTimeoutRef.current = window.setTimeout(() => {
      setPage(nextPage)
      setIsFading(false)
      fadeTimeoutRef.current = null
    }, FADE_DURATION_MS)
  }, [isReducedMotion])
  const canRotate = pageCount > 1
    && isVisible
    && isDocumentVisible
    && !isHovered
    && !isFocused
    && !isFading
    && (!isReducedMotion || ALLOW_PREVIEW_MOTION)
  const currentPage = Math.max(0, Math.min(page, pageCount - 1))
  const visibleJobs = jobs.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE)

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (event) => setIsReducedMotion(event.matches)
    const onVisibilityChange = () => setIsDocumentVisible(!document.hidden)
    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting && entry.intersectionRatio >= 0.1)
    }, { threshold: [0, 0.1] })

    observer.observe(rootRef.current)
    motion.addEventListener('change', onMotionChange)
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      observer.disconnect()
      motion.removeEventListener('change', onMotionChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.clearTimeout(fadeTimeoutRef.current)
    }
  }, [])

  useEffect(() => {
    if (!canRotate) return undefined
    const timer = window.setTimeout(() => {
      showPage((currentPage + 1) % pageCount)
    }, ROTATE_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [canRotate, currentPage, pageCount, showPage])

  return (
    <section
      ref={rootRef}
      className={`home-sponsored${isReducedMotion && ALLOW_PREVIEW_MOTION ? ' is-motion-preview' : ''}`}
      aria-labelledby="home-sponsored-title"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') setIsHovered(true)
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== 'touch') setIsHovered(false)
      }}
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false)
      }}
    >
      <div className="home-container home-sponsored-inner">
        <header className="home-sponsored-heading">
          <h2 id="home-sponsored-title">Việc làm <em>nổi bật</em></h2>
          <p className="home-sponsored-intro">Những cơ hội được ưu tiên hiển thị trên MYCODER, giúp bạn sớm tìm thấy vị trí phù hợp và kết nối với nhà tuyển dụng.</p>
          <p className="home-sponsored-slogan">Cơ hội đúng, khởi đầu tốt.</p>
        </header>
        <div className="home-sponsored-medal" aria-hidden="true">
          <img src={medal} width="326" height="409" alt="" loading="lazy" decoding="async" />
        </div>
        <div className={`home-sponsored-content${visibleJobs.length <= 3 ? ' is-single-row' : ''}`} aria-busy={isPending}>
          {visibleJobs.length > 0 ? (
            <>
              <ul
                className={`home-sponsored-jobs${isFading ? ' is-fading' : ''}`}
                aria-label="Tin tuyển dụng đang được quảng bá"
              >
                {visibleJobs.map((job) => (
                  <li key={job.id}>
                    <article className="home-sponsored-job">
                      <JobPromotionBadge isPromoted />
                      <UserAvatar src={job.avatar} name={job.company} className="home-company-logo" textClassName="text-sm" />
                      <div className="home-sponsored-job-copy">
                        <h3><Link to={`/job-detail/${job.id}`}>{job.title}</Link></h3>
                        <p>{job.company}</p>
                        <strong>{job.salary}</strong>
                        {job.isSponsored && <p className="home-sponsored-disclosure">Được tài trợ</p>}
                      </div>
                    </article>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="home-sponsored-status" role="status">
              {isPending ? 'Đang tải việc làm nổi bật…' : isError ? (
                <>Chưa tải được tin nổi bật. <button type="button" onClick={() => void refetch()}>Thử lại</button></>
              ) : 'Hiện chưa có tin đang được quảng bá.'}
            </div>
          )}
        </div>
        <Link className="home-sponsored-cta" to="/employer-job-list">
          Quảng bá tin tuyển dụng <Icon>arrow_forward</Icon>
        </Link>
      </div>
    </section>
  )
}
