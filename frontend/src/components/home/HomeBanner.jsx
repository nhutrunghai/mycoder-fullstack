import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import useEmblaCarousel from 'embla-carousel-react'

const SLIDES = [
  {
    id: 1,
    title: 'Việc IT đúng với bạn. Bước tiếp cùng MYCODER.',
    action: 'Khám phá việc làm',
    to: '/search-jobs',
  },
  {
    id: 3,
    title: 'Bên trong công ty công nghệ. Tìm hiểu công ty và những vị trí đang tuyển trên MYCODER.',
    action: 'Khám phá doanh nghiệp nổi bật',
    to: '#home-companies-title',
  },
  {
    id: 2,
    title: 'Chat cùng MYCODER. Tìm việc đúng mình.',
    action: 'Trò chuyện ngay',
    to: '/ai-agent',
  },
  {
    id: 4,
    title: 'Công nghệ có nhiều hướng. Bạn có lối đi riêng.',
    action: 'Khám phá ngành nghề IT',
    to: '#home-category-showcase-title',
  },
  {
    id: 5,
    title: 'Ý tưởng của một người. Sản phẩm của cả đội.',
    action: 'Đọc bài viết về công nghệ và nghề nghiệp',
    to: '/blog',
  },
]
const INTERVAL_MS = 6000
const CAROUSEL_OPTIONS = { loop: true, duration: 24, align: 'start' }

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
              <img
                src={`/images/home-banners/banner-${item.id}.jpg`}
                alt={item.title}
                width={2000}
                height={720}
                fetchPriority={position ? 'low' : 'high'}
                decoding="async"
                draggable="false"
              />
              {item.to.startsWith('#') ? (
                <a
                  href={item.to}
                  className="home-banner-hitarea"
                  aria-label={item.action}
                  draggable="false"
                />
              ) : (
                <Link
                  to={item.to}
                  className="home-banner-hitarea"
                  aria-label={item.action}
                  draggable="false"
                />
              )}
            </div>
          ))}
        </div>
      </div>
      <span className="home-banner-status" aria-live={isRotating ? 'off' : 'polite'} aria-atomic="true">Slide {index + 1} trên {SLIDES.length}: {slide.title}</span>
      <div className="home-banner-controls">
        <button
          type="button"
          className="home-banner-arrow home-banner-arrow-prev"
          aria-label="Banner trước"
          onClick={() => carousel?.scrollPrev(isReducedMotion)}
          onPointerEnter={(event) => setIsOverLink(event.pointerType === 'mouse')}
          onPointerLeave={() => setIsOverLink(false)}
        ><span className="material-symbols-outlined" aria-hidden="true">chevron_left</span></button>
        <div className="home-banner-dots" aria-label="Chọn slide">
          {SLIDES.map((item, position) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Slide ${position + 1}: ${item.title}`}
              aria-current={position === index ? 'true' : undefined}
              onClick={() => carousel?.scrollTo(position, isReducedMotion)}
            ><span /></button>
          ))}
        </div>
        <button
          type="button"
          className="home-banner-arrow home-banner-arrow-next"
          aria-label="Banner tiếp theo"
          onClick={() => carousel?.scrollNext(isReducedMotion)}
          onPointerEnter={(event) => setIsOverLink(event.pointerType === 'mouse')}
          onPointerLeave={() => setIsOverLink(false)}
        ><span className="material-symbols-outlined" aria-hidden="true">chevron_right</span></button>
      </div>
    </section>
  )
}
