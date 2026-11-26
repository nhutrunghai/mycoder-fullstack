import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import useEmblaCarousel from 'embla-carousel-react'
import developerPhoto from '../../assets/home-developer.webp'
import mobileDeveloperPhoto from '../../assets/home-developer-mobile.webp'
import codePhoto from '../../assets/home-slide-code.webp'
import mobileCodePhoto from '../../assets/home-slide-code-mobile.webp'
import teamPhoto from '../../assets/home-slide-team.webp'
import mobileTeamPhoto from '../../assets/home-slide-team-mobile.webp'

const SLIDES = [
  {
    id: 'careers',
    image: developerPhoto,
    mobileImage: mobileDeveloperPhoto,
    title: ['Công việc mới,', 'đúng chuyên môn.'],
    description: 'Cơ hội cho developer tại MYCODER.',
    action: 'Khám phá việc làm',
    to: '/search-jobs',
  },
  {
    id: 'code',
    image: codePhoto,
    mobileImage: mobileCodePhoto,
    title: ['Backend Developer.', 'Bước tiến tiếp theo.'],
    description: 'Tìm công việc phù hợp với kỹ năng của bạn.',
    action: 'Tìm việc Backend',
    to: '/search-jobs?q=Backend',
  },
  {
    id: 'team',
    image: teamPhoto,
    mobileImage: mobileTeamPhoto,
    title: ['Việc IT cho Fresher.', 'Bắt đầu từ đây.'],
    description: 'Khám phá cơ hội dành cho Fresher.',
    action: 'Xem việc Fresher',
    to: '/search-jobs?level=fresher',
  },
]
const INTERVAL_MS = 6000
const CAROUSEL_OPTIONS = { loop: true, duration: 24, align: 'start' }

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

export default function HomeBanner() {
  const rootRef = useRef(null)
  const [viewportRef, carousel] = useEmblaCarousel(CAROUSEL_OPTIONS)
  const [index, setIndex] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isOverLink, setIsOverLink] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const [isVisible, setIsVisible] = useState(true)
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => !document.hidden)
  const [isReducedMotion, setIsReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const slide = SLIDES[index]
  const isRotating = !isOverLink && !isFocused && !isDragging && isVisible && isDocumentVisible

  useEffect(() => {
    if (!carousel) return undefined
    const onSelect = () => setIndex(carousel.selectedScrollSnap())
    const onPointerDown = () => setIsDragging(true)
    const onPointerUp = () => setIsDragging(false)
    carousel.on('select', onSelect).on('reInit', onSelect)
    carousel.on('pointerDown', onPointerDown).on('pointerUp', onPointerUp)
    return () => {
      carousel.off('select', onSelect).off('reInit', onSelect)
      carousel.off('pointerDown', onPointerDown).off('pointerUp', onPointerUp)
    }
  }, [carousel])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (event) => setIsReducedMotion(event.matches)
    const onVisibilityChange = () => setIsDocumentVisible(!document.hidden)
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.15 })
    observer.observe(rootRef.current)
    motion.addEventListener('change', onMotionChange)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', onMotionChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  useEffect(() => {
    if (!carousel || !isRotating) return undefined
    const timer = window.setTimeout(() => {
      carousel.scrollNext()
    }, INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [carousel, isRotating, index])

  return (
    <section
      ref={rootRef}
      className={`home-banner${isDragging ? ' is-dragging' : ''}`}
      aria-roledescription="trình chiếu"
      aria-label="Cơ hội nghề nghiệp MYCODER"
      onFocusCapture={(event) => setIsFocused(event.target.matches(':focus-visible'))}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false)
      }}
      onKeyDown={(event) => {
        setIsFocused(true)
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
          event.preventDefault()
          if (event.key === 'ArrowLeft') carousel?.scrollPrev(isReducedMotion)
          else carousel?.scrollNext(isReducedMotion)
        }
      }}
    >
      <div className="home-banner-viewport" ref={viewportRef}>
        <div className="home-banner-track">
          {SLIDES.map((item, position) => (
            <div
              key={item.id}
              className={`home-banner-slide home-banner-${item.id}`}
              role="group"
              aria-roledescription="slide"
              aria-label={`${position + 1} / ${SLIDES.length}`}
              aria-hidden={position !== index}
              inert={position !== index}
            >
              <div className="home-banner-media" aria-hidden="true">
                <picture>
                  <source media="(max-width: 640px)" srcSet={item.mobileImage} />
                  <img
                    src={item.image}
                    alt=""
                    width={position ? 1280 : 1600}
                    height={position ? 680 : 1068}
                    fetchPriority={position ? 'low' : 'high'}
                    decoding="async"
                    draggable="false"
                  />
                </picture>
              </div>
              <div className="home-banner-copy">
                <p className="home-banner-brand">MYCODER <span>/ Careers</span></p>
                <h2>{item.title.map((line) => <span key={line}>{line}</span>)}</h2>
                <p className="home-banner-description">{item.description}</p>
                <Link
                  to={item.to}
                  className="home-banner-link"
                  draggable="false"
                  onPointerEnter={(event) => setIsOverLink(event.pointerType === 'mouse')}
                  onPointerLeave={() => setIsOverLink(false)}
                >{item.action} <Icon>arrow_forward</Icon></Link>
              </div>
            </div>
          ))}
        </div>
      </div>
      <span className="home-banner-status" aria-live={isRotating ? 'off' : 'polite'} aria-atomic="true">Slide {index + 1} trên {SLIDES.length}: {slide.title.join(' ')}</span>
      <div className="home-banner-controls">
        <div className="home-banner-dots" aria-label="Chọn slide">
          {SLIDES.map((item, position) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Slide ${position + 1}: ${item.title.join(' ')}`}
              aria-current={position === index ? 'true' : undefined}
              onClick={() => carousel?.scrollTo(position, isReducedMotion)}
            ><span /></button>
          ))}
        </div>
        <div className="home-banner-arrows">
          <span className="home-banner-count" aria-hidden="true">{index + 1} / {SLIDES.length}</span>
          <button type="button" onClick={() => carousel?.scrollPrev(isReducedMotion)} aria-label="Slide trước" title="Slide trước"><Icon>chevron_left</Icon></button>
          <button type="button" onClick={() => carousel?.scrollNext(isReducedMotion)} aria-label="Slide tiếp theo" title="Slide tiếp theo"><Icon>chevron_right</Icon></button>
        </div>
      </div>
    </section>
  )
}
