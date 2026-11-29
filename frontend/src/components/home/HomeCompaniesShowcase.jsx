import { useEffect, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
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

function categoryIdsFor(category) {
  return [category.id, ...(category.children || []).map((child) => child.id)].filter(Boolean)
}

function CompanyCarousel({ companies, categories }) {
  const sectionRef = useRef(null)
  const categoryListRef = useRef(null)
  const [selected, setSelected] = useState(0)
  const [activeCategory, setActiveCategory] = useState('')
  const [paused, setPaused] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [visible, setVisible] = useState(false)
  const [documentVisible, setDocumentVisible] = useState(() => !document.hidden)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const activeCategoryOption = categories.find((category) => category.id === activeCategory)
  const categoryIds = activeCategoryOption ? categoryIdsFor(activeCategoryOption) : []
  const visibleCompanies = activeCategory
    ? companies.filter((company) => categoryIds.some((id) => company.categoryIds.includes(id)))
    : companies
  const selectedCompany = visibleCompanies[selected % Math.max(visibleCompanies.length, 1)]
  const remainingCompanies = visibleCompanies.filter((company) => company.id !== selectedCompany?.id)
  const rotating = visibleCompanies.length > 1 && !paused && !hovered && !focused && !reducedMotion && visible && documentVisible

  useEffect(() => {
    if (!rotating) return
    const timer = window.setTimeout(() => setSelected((value) => (value + 1) % visibleCompanies.length), 8000)
    return () => window.clearTimeout(timer)
  }, [rotating, selected, visibleCompanies.length])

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

  function selectCategory(categoryId) {
    setActiveCategory(categoryId)
    setSelected(0)
  }

  return (
    <section ref={sectionRef} className="home-companies" aria-labelledby="home-companies-title"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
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

        <div className="company-showcase-shell">
          <header className="company-showcase-banner">
            <div className="company-showcase-banner-copy">
              <span>JOBGO · NHÀ TUYỂN DỤNG NỔI BẬT</span>
              <h3>Thương hiệu lớn tiêu biểu</h3>
              <p>Những công ty có nhiều cơ hội nghề nghiệp dành cho bạn</p>
            </div>
            <img className="company-showcase-banner-art" src="/home/featured-companies-art.png" alt="" aria-hidden="true" />
            <span className="company-showcase-banner-badge">Đang tuyển dụng</span>
          </header>

          {categories.length > 0 && (
            <div className="company-showcase-category-row">
              <div className="company-showcase-categories" role="group" aria-label="Lọc công ty theo ngành nghề" ref={categoryListRef}>
                <button type="button" className={activeCategory ? '' : 'is-active'} aria-pressed={!activeCategory}
                  onClick={() => selectCategory('')}>Tất cả</button>
                {categories.map((category) => (
                  <button key={category.id} type="button" className={activeCategory === category.id ? 'is-active' : ''}
                    aria-pressed={activeCategory === category.id} onClick={() => selectCategory(category.id)}>
                    {category.name}
                  </button>
                ))}
              </div>
              <div className="company-showcase-category-arrows" aria-label="Cuộn danh sách ngành nghề">
                <button type="button" aria-label="Ngành nghề trước" title="Cuộn sang trái"
                  onClick={() => categoryListRef.current?.scrollBy({ left: -220, behavior: reducedMotion ? 'instant' : 'smooth' })}>
                  <Icon>chevron_left</Icon>
                </button>
                <button type="button" aria-label="Ngành nghề tiếp theo" title="Cuộn sang phải"
                  onClick={() => categoryListRef.current?.scrollBy({ left: 220, behavior: reducedMotion ? 'instant' : 'smooth' })}>
                  <Icon>chevron_right</Icon>
                </button>
              </div>
            </div>
          )}

          {selectedCompany ? (
            <div className="company-showcase-board" id="company-showcase-board" aria-live={rotating ? 'off' : 'polite'}>
              <article className="company-showcase-featured">
                <span className="company-showcase-eyebrow"><Icon>business_center</Icon> KẾT NỐI DOANH NGHIỆP</span>
                <Link className="company-showcase-featured-logo" to={`/companies/${selectedCompany.id}`} aria-label={`Xem công ty ${selectedCompany.name}`}>
                  <UserAvatar src={selectedCompany.logo} name={selectedCompany.name} className="company-showcase-logo" />
                </Link>
                <h3><Link to={`/companies/${selectedCompany.id}`}>{selectedCompany.name}</Link></h3>
                {selectedCompany.address && <p className="company-showcase-address" title={selectedCompany.address}><Icon>location_on</Icon>{selectedCompany.address}</p>}
                <p className="company-showcase-count"><strong>{selectedCompany.totalJobs}</strong> vị trí đang tuyển</p>
                <Link className="company-showcase-profile" to={`/companies/${selectedCompany.id}`}>Khám phá công ty <Icon>arrow_forward</Icon></Link>
              </article>

              <div className="company-showcase-content">
                <header className="company-showcase-openings-heading">
                  <h3>Vị trí dành cho bạn</h3>
                  <Link to={`/companies/${selectedCompany.id}`}>Xem tất cả <Icon>north_east</Icon></Link>
                </header>
                <ul className="company-showcase-jobs">
                  {selectedCompany.jobs.map((job) => (
                    <li key={job.id}>
                      <Link className="company-showcase-job" to={`/job-detail/${job.id}`}>
                        <h4 title={job.title}>{job.title}</h4>
                        <p className="company-showcase-salary">{job.salary}</p>
                        <p className="company-showcase-job-location" title={job.location}><Icon>location_on</Icon>{job.location}</p>
                        <footer><span>{experienceLabel(job)}</span><Icon>arrow_forward</Icon></footer>
                      </Link>
                    </li>
                  ))}
                </ul>
                {remainingCompanies.length > 0 && (
                  <div className="company-showcase-company-grid" aria-label="Doanh nghiệp khác">
                    {remainingCompanies.map((company) => (
                      <Link key={company.id} className="company-showcase-company" to={`/companies/${company.id}`}>
                        <UserAvatar src={company.logo} name={company.name} className="company-showcase-company-logo" />
                        <span className="company-showcase-company-copy">
                          <strong title={company.name}>{company.name}</strong>
                          <span>{company.address || 'Doanh nghiệp đã xác thực'}</span>
                        </span>
                        <span className="company-showcase-company-count"><Icon>business_center</Icon>{company.totalJobs}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <p className="company-showcase-empty" role="status">Chưa có doanh nghiệp tuyển dụng trong ngành này.</p>
          )}

          {visibleCompanies.length > 1 && (
            <nav className="company-showcase-controls" aria-label="Chọn doanh nghiệp nổi bật">
              <div className="company-showcase-dots">
                {visibleCompanies.map((company, index) => (
                  <button key={company.id} type="button" aria-label={`Hiển thị ${company.name}`}
                    aria-current={selected === index ? 'true' : undefined}
                    onClick={() => setSelected(index)}><span /></button>
                ))}
              </div>
              <div className="company-showcase-navigation">
                <span className="company-showcase-page" aria-live="polite" aria-atomic="true">
                  {String((selected % visibleCompanies.length) + 1).padStart(2, '0')} / {String(visibleCompanies.length).padStart(2, '0')}
                </span>
                {!reducedMotion && (
                  <button type="button" aria-label={paused ? 'Tiếp tục chuyển công ty' : 'Tạm dừng chuyển công ty'}
                    title={paused ? 'Tiếp tục chuyển công ty' : 'Tạm dừng chuyển công ty'} aria-pressed={paused}
                    onClick={() => setPaused((value) => !value)}><Icon>{paused ? 'play_arrow' : 'pause'}</Icon></button>
                )}
                <button type="button" aria-label="Công ty trước" title="Công ty trước"
                  onClick={() => setSelected((value) => (value - 1 + visibleCompanies.length) % visibleCompanies.length)}><Icon>chevron_left</Icon></button>
                <button type="button" aria-label="Công ty tiếp theo" title="Công ty tiếp theo"
                  onClick={() => setSelected((value) => (value + 1) % visibleCompanies.length)}><Icon>chevron_right</Icon></button>
              </div>
            </nav>
          )}
        </div>
      </div>
    </section>
  )
}

export default function HomeCompaniesShowcase({ categories = [] }) {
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

  const visibleCategories = categories.filter((category) => !category.parentId
    && query.data.some((company) => categoryIdsFor(category).some((id) => company.categoryIds.includes(id))))

  return <CompanyCarousel companies={query.data} categories={visibleCategories} />
}
