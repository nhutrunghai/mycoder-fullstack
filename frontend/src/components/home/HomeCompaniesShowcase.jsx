import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import useEmblaCarousel from 'embla-carousel-react'
import UserAvatar from '../UserAvatar.jsx'
import { loadCompanyShowcase } from '../../data/apiClient.js'
import './home-companies-showcase.css'

const jobCountFormat = new Intl.NumberFormat('vi-VN')

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function CompanyLogo({ company }) {
  return (
    <div className="company-showcase-logo-frame" aria-hidden="true">
      <UserAvatar key={company.id} src={company.logo} name={company.name} className="company-showcase-logo" />
    </div>
  )
}

function JobCount({ total }) {
  return (
    <span className="company-showcase-count">
      <Icon>work_outline</Icon>
      <span><strong>{jobCountFormat.format(total)}</strong> việc làm đang tuyển</span>
    </span>
  )
}

function FeaturedCompany({ company }) {
  const profile = `/companies/${company.id}`

  return (
    <article className="company-showcase-featured">
      <span className="company-showcase-featured-label">Doanh nghiệp tiêu điểm</span>
      <CompanyLogo company={company} />
      <div className="company-showcase-featured-copy">
        <h3>{company.name}</h3>
        {company.address && <p title={company.address}>{company.address}</p>}
      </div>
      <JobCount total={company.totalJobs} />
      <Link className="company-showcase-profile" to={profile}>Khám phá công ty <Icon>arrow_forward</Icon></Link>
    </article>
  )
}

function CompanyTile({ company }) {
  return (
    <li>
      <Link className="company-showcase-tile" to={`/companies/${company.id}`}>
        <div className="company-showcase-tile-identity">
          <CompanyLogo company={company} />
          <div className="company-showcase-tile-copy">
            <h3 title={company.name}>{company.name}</h3>
            {company.address && <p title={company.address}>{company.address}</p>}
          </div>
        </div>
        <JobCount total={company.totalJobs} />
      </Link>
    </li>
  )
}

const SHOWCASE_PAGE_SIZE = 10
const SHOWCASE_INTERVAL_MS = 6000
const SHOWCASE_CAROUSEL_OPTIONS = { loop: true, duration: 26, align: 'start' }

function CompanyShowcase({ companies }) {
  const rootRef = useRef(null)
  const [viewportRef, carousel] = useEmblaCarousel(SHOWCASE_CAROUSEL_OPTIONS)
  const [location, setLocation] = useState('')
  const [page, setPage] = useState(0)
  const [isVisible, setIsVisible] = useState(true)
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => !document.hidden)
  const [isFocused, setIsFocused] = useState(false)
  const locations = [...new Set(companies.map((company) => company.address).filter(Boolean))]
  const activeLocation = locations.includes(location) ? location : ''
  const visibleCompanies = activeLocation ? companies.filter((company) => company.address === activeLocation) : companies
  const pageCount = Math.ceil(visibleCompanies.length / SHOWCASE_PAGE_SIZE)
  const currentPage = Math.min(page, Math.max(0, pageCount - 1))

  useEffect(() => {
    if (!carousel) return undefined
    const onSelect = () => setPage(carousel.selectedScrollSnap())
    carousel.on('select', onSelect).on('reInit', onSelect)
    onSelect()
    return () => carousel.off('select', onSelect).off('reInit', onSelect)
  }, [carousel])

  useEffect(() => {
    if (!carousel) return undefined
    const frame = window.requestAnimationFrame(() => carousel.scrollTo(0, true))
    return () => window.cancelAnimationFrame(frame)
  }, [activeLocation, carousel])

  useEffect(() => {
    const onVisibilityChange = () => setIsDocumentVisible(!document.hidden)
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting), { threshold: 0.15 })
    if (rootRef.current) observer.observe(rootRef.current)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  useEffect(() => {
    if (!carousel || pageCount < 2 || !isVisible || !isDocumentVisible || isFocused) return undefined
    const timer = window.setTimeout(() => carousel.scrollNext(), SHOWCASE_INTERVAL_MS)
    return () => window.clearTimeout(timer)
  }, [carousel, isDocumentVisible, isFocused, isVisible, page, pageCount])

  function resumeAfterFocus(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsFocused(false)
  }

  function changeLocation(nextLocation) {
    setLocation(nextLocation)
    setPage(0)
  }

  return (
    <section
      ref={rootRef}
      className="home-companies"
      aria-labelledby="home-companies-title"
      onFocusCapture={() => setIsFocused(true)}
      onBlurCapture={resumeAfterFocus}
    >
      <div className="home-container">
        <div className="company-showcase-shell">
          <header className="company-showcase-banner">
            <div className="company-showcase-banner-copy">
              <h2 id="home-companies-title">Doanh nghiệp nổi bật</h2>
              <p>Khám phá những đội ngũ đang mở rộng và tuyển dụng trên MYCODER.</p>
            </div>
          </header>
          <div className="company-showcase-toolbar">
            {locations.length > 1 && (
              <div className="company-showcase-filters" role="group" aria-label="Lọc doanh nghiệp theo địa điểm">
                {['', ...locations].map((item) => (
                  <button
                    key={item}
                    type="button"
                    title={item || undefined}
                    aria-pressed={activeLocation === item}
                    onClick={() => changeLocation(item)}
                  >{item || 'Tất cả'}</button>
                ))}
              </div>
            )}
          </div>
          {visibleCompanies.length > 0 ? (
            <div
              className="company-showcase-slider"
              role="region"
              aria-roledescription="carousel"
              aria-label="Danh sách doanh nghiệp nổi bật"
            >
              {pageCount > 1 && (
                <>
                  <button
                    className="company-showcase-side-button is-prev"
                    type="button"
                    aria-label="Trang doanh nghiệp trước"
                    title="Trang trước"
                    onClick={() => carousel?.scrollPrev()}
                  >
                    <Icon>chevron_left</Icon>
                  </button>
                  <button
                    className="company-showcase-side-button is-next"
                    type="button"
                    aria-label="Trang doanh nghiệp tiếp theo"
                    title="Trang tiếp theo"
                    onClick={() => carousel?.scrollNext()}
                  >
                    <Icon>chevron_right</Icon>
                  </button>
                </>
              )}
              <div className="company-showcase-viewport" ref={viewportRef}>
                <div className="company-showcase-track">
                  {Array.from({ length: pageCount }, (_, pageIndex) => {
                    const pageCompanies = visibleCompanies.slice(
                      pageIndex * SHOWCASE_PAGE_SIZE,
                      (pageIndex + 1) * SHOWCASE_PAGE_SIZE,
                    )
                    const [featured, ...otherCompanies] = pageCompanies
                    const sideCompanies = otherCompanies.slice(0, 6)
                    const bottomCompanies = otherCompanies.slice(6, 9)
                    const isActive = pageIndex === currentPage

                    return (
                      <div
                        className="company-showcase-slide"
                        key={pageIndex}
                        role="group"
                        aria-roledescription="slide"
                        aria-label={`${pageIndex + 1} / ${pageCount}`}
                        aria-hidden={!isActive}
                        inert={!isActive}
                      >
                        <div className={`company-showcase-content${pageCompanies.length <= 2 ? ' is-compact' : ''}`}>
                          <FeaturedCompany company={featured} />
                          {sideCompanies.length > 0 && (
                            <ul className="company-showcase-grid" aria-label="Các doanh nghiệp đang tuyển dụng">
                              {sideCompanies.map((company) => <CompanyTile key={company.id} company={company} />)}
                            </ul>
                          )}
                        </div>
                        {bottomCompanies.length > 0 && (
                          <ul className="company-showcase-bottom-grid" aria-label="Thêm doanh nghiệp đang tuyển dụng">
                            {bottomCompanies.map((company) => <CompanyTile key={company.id} company={company} />)}
                          </ul>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          ) : <p className="company-showcase-empty">Không có doanh nghiệp phù hợp với địa điểm này.</p>}
          <span className="company-showcase-summary">{visibleCompanies.length} doanh nghiệp đang tuyển dụng</span>
        </div>
      </div>
    </section>
  )
}

export default function HomeCompaniesShowcase() {
  const query = useQuery({
    queryKey: ['companies', 'home-showcase', 'ranked'],
    queryFn: loadCompanyShowcase,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  })
  if (query.isPending || query.isError) {
    return (
      <section className="home-companies" aria-label="Doanh nghiệp đang tuyển dụng" aria-busy={query.isPending}>
        <div className="home-container company-showcase-status">
          {query.isPending ? <p role="status">Đang tải doanh nghiệp...</p> : <>
            <p role="alert">Chưa tải được danh sách doanh nghiệp.</p>
            <button className="home-secondary" type="button" disabled={query.isFetching} onClick={() => query.refetch()}><Icon>refresh</Icon> Thử lại</button>
          </>}
        </div>
      </section>
    )
  }
  if (!query.data?.length) return null
  return <CompanyShowcase companies={query.data} />
}
