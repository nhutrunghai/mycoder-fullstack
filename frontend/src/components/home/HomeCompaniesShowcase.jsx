import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import useEmblaCarousel from 'embla-carousel-react'
import UserAvatar from '../UserAvatar.jsx'
import { loadCompanyShowcase } from '../../data/apiClient.js'
import './home-companies-showcase.css'

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function experienceLabel(job) {
  const value = job.experience || job.workMode
  return { manager: 'Quản lý', lead: 'Trưởng nhóm', senior: 'Cấp cao', middle: 'Trung cấp', junior: 'Sơ cấp', intern: 'Thực tập sinh', fresher: 'Mới tốt nghiệp' }[value?.toLowerCase()] || value
}

function CompanyCarousel({ companies }) {
  const sectionRef = useRef(null)
  const [selected, setSelected] = useState(0)
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [documentVisible, setDocumentVisible] = useState(() => !document.hidden)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [carouselRef, carousel] = useEmblaCarousel({ loop: true, duration: reducedMotion ? 0 : 35, watchDrag: !reducedMotion })
  const rotating = companies.length > 1 && !paused && !hovered && !focused && !reducedMotion && visible && documentVisible

  useEffect(() => {
    if (!carousel) return
    const update = () => setSelected(carousel.selectedScrollSnap())
    carousel.on('select', update).on('reInit', update)
    return () => { carousel.off('select', update).off('reInit', update) }
  }, [carousel])

  useEffect(() => {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotion = (event) => setReducedMotion(event.matches)
    const onVisibility = () => setDocumentVisible(!document.hidden)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.15 })
    observer.observe(sectionRef.current)
    motion.addEventListener('change', onMotion)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', onMotion)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (!rotating || !carousel) return
    const timer = window.setTimeout(() => carousel.scrollNext(), 8000)
    return () => window.clearTimeout(timer)
  }, [carousel, rotating, selected])

  return (
    <section ref={sectionRef} className="home-companies" aria-labelledby="home-companies-title"
      aria-roledescription="băng chuyền" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)} onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}>
      <div className="home-container">
        <header className="home-companies-heading">
          <div>
            <h2 id="home-companies-title">Doanh nghiệp đang tuyển dụng</h2>
            <p>Cơ hội mới từ những công ty có nhiều vị trí đang tuyển nhất.</p>
          </div>
          <Link to="/search-jobs" className="home-company-all">Tất cả việc làm <Icon>arrow_forward</Icon></Link>
        </header>
        <div className="company-showcase-viewport" ref={carouselRef}>
          <div className="company-showcase-track" aria-live={rotating ? 'off' : 'polite'}>
            {companies.map((company, index) => (
              <article key={company.id} className={`company-showcase-slide${selected === index ? ' is-selected' : ''}`}
                role="group" aria-roledescription="trang" aria-label={`${index + 1} / ${companies.length}: ${company.name}`}
                aria-hidden={selected !== index} inert={selected !== index}>
                <div className="company-showcase-identity">
                  <span className="company-showcase-eyebrow"><Icon>business_center</Icon> KẾT NỐI DOANH NGHIỆP</span>
                  <UserAvatar src={company.logo} name={company.name} className="company-showcase-logo" />
                  <h3><Link to={`/companies/${company.id}`}>{company.name}</Link></h3>
                  {company.address && <p className="company-showcase-address" title={company.address}><Icon>location_on</Icon>{company.address}</p>}
                  <p className="company-showcase-count"><strong>{company.totalJobs}</strong> vị trí đang tuyển</p>
                  <Link className="company-showcase-profile" to={`/companies/${company.id}`}>Khám phá công ty <Icon>arrow_forward</Icon></Link>
                </div>
                <div className="company-showcase-openings">
                  <header>
                    <h4>Vị trí dành cho bạn</h4>
                    <Link to={`/companies/${company.id}`}>Xem tất cả <Icon>north_east</Icon></Link>
                  </header>
                  <ul className="company-showcase-jobs">
                    {company.jobs.map((job) => (
                      <li key={job.id}>
                        <Link className="company-showcase-job" to={`/job-detail/${job.id}`}>
                          <h5 title={job.title}>{job.title}</h5>
                          <p className="company-showcase-salary">{job.salary}</p>
                          <p className="company-showcase-job-location" title={job.location}><Icon>location_on</Icon>{job.location}</p>
                          <footer><span>{experienceLabel(job)}</span><Icon>arrow_forward</Icon></footer>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </div>
        {companies.length > 1 && (
          <nav className="company-showcase-controls" aria-label="Chọn doanh nghiệp">
            <div className="company-showcase-dots">
              {companies.map((company, index) => (
                <button key={company.id} type="button" aria-label={`Xem ${company.name}`} title={company.name}
                  aria-current={selected === index ? 'true' : undefined}
                  onClick={() => carousel?.scrollTo(index, reducedMotion)}><span /></button>
              ))}
            </div>
            <div className="company-showcase-navigation">
              <span className="company-showcase-page">{String(selected + 1).padStart(2, '0')} / {String(companies.length).padStart(2, '0')}</span>
              {!reducedMotion && <button type="button" aria-label={paused ? 'Tiếp tục chuyển công ty' : 'Tạm dừng chuyển công ty'}
                title={paused ? 'Tiếp tục chuyển công ty' : 'Tạm dừng chuyển công ty'} aria-pressed={paused}
                onClick={() => setPaused((value) => !value)}><Icon>{paused ? 'play_arrow' : 'pause'}</Icon></button>}
              <button type="button" aria-label="Công ty trước" title="Công ty trước" onClick={() => carousel?.scrollPrev(reducedMotion)}><Icon>chevron_left</Icon></button>
              <button type="button" aria-label="Công ty tiếp theo" title="Công ty tiếp theo" onClick={() => carousel?.scrollNext(reducedMotion)}><Icon>chevron_right</Icon></button>
            </div>
          </nav>
        )}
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
  return <CompanyCarousel companies={query.data} />
}
