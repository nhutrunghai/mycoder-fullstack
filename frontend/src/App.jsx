import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import UserAvatar from './components/UserAvatar.jsx'
import JobHoverPreview from './components/JobHoverPreview.jsx'
import PublicHeader from './components/layout/PublicHeader.jsx'
import PublicFooter from './components/layout/PublicFooter.jsx'
import HomeBanner from './components/home/HomeBanner.jsx'
import HomeJobTip from './components/home/HomeJobTip.jsx'
import HomeSearchInput from './components/home/HomeSearchInput.jsx'
import HomeJobFilters from './components/home/HomeJobFilters.jsx'
import HomeSponsoredJobs from './components/home/HomeSponsoredJobs.jsx'
import HomeCategoryShowcase from './components/home/HomeCategoryShowcase.jsx'
import HomeCompaniesShowcase from './components/home/HomeCompaniesShowcase.jsx'
import JobPromotionBadge from './components/home/JobPromotionBadge.jsx'
import useActiveHomePromotions from './components/home/useActiveHomePromotions.js'
import FloatingQuickActions from './components/home/FloatingQuickActions.jsx'
import LocationSelect from './components/home/LocationSelect.jsx'
import useCurrentUser from './hooks/useCurrentUser.js'
import { useFavoriteStore } from './stores/useFavoriteStore.js'
import { loadFeaturedJobs, loadHomeMeta, loadLatestJobs } from './data/apiClient.js'
import './home.css'

const PAGE_LIMIT = 9
const LATEST_BATCH = PAGE_LIMIT * 2
const JOB_PAGE_INTERVAL_MS = 8000
const ALLOW_PREVIEW_MOTION = import.meta.env.DEV && import.meta.env.VITE_HOME_PREVIEW_MOTION === 'true'
const LOCATIONS = [
  { label: 'Tất cả địa điểm', value: '' },
  { label: 'Hà Nội', value: 'Ha Noi' },
  { label: 'Hồ Chí Minh', value: 'Ho Chi Minh' },
  { label: 'Đà Nẵng', value: 'Da Nang' },
  { label: 'Hải Phòng', value: 'Hai Phong' },
  { label: 'Cần Thơ', value: 'Can Tho' },
  { label: 'Remote', value: 'Remote' },
]
const HOME_CATEGORIES = [
  ['backend-development', 'Backend'],
  ['frontend-development', 'Frontend'],
  ['fullstack-development', 'Fullstack'],
  ['mobile-development', 'Mobile'],
  ['devops-cloud', 'DevOps / Cloud'],
  ['data-ai-machine-learning', 'Data / AI'],
]

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function searchUrl(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
  return `/search-jobs${params.size ? `?${params}` : ''}`
}

function getHomeJobParams(dimension, value) {
  if (!value) return {}
  if (dimension === 'location') return value === 'Remote' ? { job_type: 'remote' } : { location: value }
  if (dimension === 'salary') return { salary_band: value }
  if (dimension === 'experience') return { level: value }
  return { category_id: value }
}

function HomeCategories({ categories }) {
  if (!categories.length) return null

  return (
    <nav className="home-categories" aria-labelledby="home-category-title">
      <h2 id="home-category-title">Lĩnh vực tuyển dụng</h2>
      <ul>
        {categories.map(({ id, name, label, children }) => (
          <li key={id}>
            {children.length ? (
              <details>
                <summary>{label} <Icon>expand_more</Icon></summary>
                <Link to={searchUrl({ category_id: id, category_name: name })}>Tất cả {label}</Link>
                {children.map((child) => <Link key={child.id} to={searchUrl({ category_id: child.id, category_name: child.name })}>{child.name}</Link>)}
              </details>
            ) : (
              <Link to={searchUrl({ category_id: id, category_name: name })}>
                <span>{label}</span>
                <Icon>chevron_right</Icon>
              </Link>
            )}
          </li>
        ))}
      </ul>
    </nav>
  )
}

function JobCard({ job, isSaved, onSave, isPromoted }) {
  const location = LOCATIONS.find((item) => item.value === job.location)?.label || job.location
  const skills = [...new Set(job.skills)].filter(Boolean).slice(0, 3)

  return (
    <article className={`home-job${isPromoted ? ' is-promoted' : ''}`}>
      <JobPromotionBadge isPromoted={isPromoted} />
      <div className="home-job-company">
        <UserAvatar src={job.avatar} name={job.company} className="home-company-logo" textClassName="text-sm" />
        <div className="home-job-company-copy">
          <div className="home-job-title" role="heading" aria-level={3}><JobHoverPreview job={job} /></div>
          <p title={job.company}>{job.company}</p>
        </div>
        <button
          type="button"
          className="home-save"
          aria-label={`${isSaved ? 'Bỏ lưu' : 'Lưu'} việc làm ${job.title}`}
          aria-pressed={isSaved}
          title={isSaved ? 'Bỏ lưu việc làm' : 'Lưu việc làm'}
          onClick={() => onSave(job.id)}
        >
          <Icon>favorite</Icon>
        </button>
      </div>
      <div className="home-job-facts">
        <p className="home-job-salary">{job.salary}</p>
        <p className="home-job-location" title={location}>{location}</p>
      </div>
      <p className="home-job-meta">{[job.experience, job.workMode].filter(Boolean).join(' · ')}</p>
      {skills.length > 0 && (
        <ul className="home-job-skills" aria-label="Kỹ năng">
          {skills.map((skill) => <li key={skill}>{skill}</li>)}
        </ul>
      )}
    </article>
  )
}

function batchForPage(source, page) {
  return source === 'latest' ? Math.ceil(page / 2) : page
}

function homeJobsQuery(source, page, filters = {}) {
  const limit = source === 'latest' ? LATEST_BATCH : PAGE_LIMIT
  const batch = batchForPage(source, page)
  return {
    queryKey: ['jobs', 'home', source, { page: batch, limit, filters }],
    queryFn: () => (source === 'featured' ? loadFeaturedJobs : loadLatestJobs)({ page: batch, limit, filters }),
    staleTime: 60000,
    retry: 1,
  }
}

// Keep both halves of a fetched batch in the same order when paging back and forth.
function alternateCompanies(jobs = []) {
  const ordered = []
  for (let start = 0; start < jobs.length; start += LATEST_BATCH) {
    const groups = new Map()
    for (const job of jobs.slice(start, start + LATEST_BATCH)) {
      const key = job.companyId || job.company
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push(job)
    }
    for (let i = 0; groups.size; i++) {
      for (const [key, group] of groups) {
        ordered.push(group[i])
        if (i + 1 === group.length) groups.delete(key)
      }
    }
  }
  return ordered
}

export default function App() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const session = useCurrentUser()
  const favoriteSet = useFavoriteStore((state) => state.favoriteIds)
  const toggleFavoriteInStore = useFavoriteStore((state) => state.toggle)
  const searchInputRef = useRef(null)
  const listingsRef = useRef(null)
  const pageRequestRef = useRef(0)
  const [search, setSearch] = useState('')
  const [location, setLocation] = useState('')
  const [categories, setCategories] = useState([])
  const [showcaseCategories, setShowcaseCategories] = useState([])
  const [{ mode, page }, setSelection] = useState({ mode: 'companies', page: 1 })
  const [filter, setFilter] = useState({ dimension: 'location', value: '' })
  const filters = useMemo(() => getHomeJobParams(filter.dimension, filter.value), [filter])
  const [isReducedMotion, setIsReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [pendingPage, setPendingPage] = useState(null)
  const [failedPage, setFailedPage] = useState(null)
  const [isJobsFocused, setIsJobsFocused] = useState(false)
  const [isJobsVisible, setIsJobsVisible] = useState(false)
  const [isDocumentVisible, setIsDocumentVisible] = useState(() => !document.hidden)
  const [favoriteError, setFavoriteError] = useState('')
  const source = mode === 'companies' ? 'latest' : mode
  const jobsQuery = useQuery(homeJobsQuery(source, page, filters))
  const featuredQuery = useActiveHomePromotions()
  const view = jobsQuery.data
  const totalJobs = Number(view?.pagination?.total ?? 0)
  const totalPages = Math.max(1, Math.ceil(totalJobs / PAGE_LIMIT))
  const orderedJobs = mode === 'companies' ? alternateCompanies(view?.jobs) : view?.jobs || []
  const offset = source === 'latest' ? ((page - 1) % 2) * PAGE_LIMIT : 0
  const visibleJobs = orderedJobs.slice(offset, offset + PAGE_LIMIT)
  const reduceHomeMotion = isReducedMotion && !ALLOW_PREVIEW_MOTION
  const isRotating = !reduceHomeMotion && !isJobsFocused
    && isJobsVisible && isDocumentVisible && !jobsQuery.isFetching && !jobsQuery.isError
    && !pendingPage && !failedPage && totalPages > 1 && visibleJobs.length > 0

  useEffect(() => {
    let active = true

    loadHomeMeta().then((meta) => {
      if (!active) return
      const bySlug = new Map((meta?.categories || []).map((category) => [category.slug, category]))
      setShowcaseCategories(meta.categories.map((category) => ({
        ...category,
        children: meta.categories.filter((child) => child.parentId === category.id),
      })))
      setCategories(HOME_CATEGORIES.flatMap(([slug, label]) => {
        const category = bySlug.get(slug)
        return category ? [{ ...category, label, children: meta.categories.filter((child) => child.parentId === category.id) }] : []
      }))
    }).catch(() => {})

    return () => { active = false }
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setIsJobsVisible(entry.isIntersecting && entry.intersectionRatio >= 0.1)
    }, { threshold: [0, 0.1] })
    observer.observe(listingsRef.current)
    const onVisibilityChange = () => setIsDocumentVisible(!document.hidden)
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onMotionChange = (event) => setIsReducedMotion(event.matches)
    motion.addEventListener('change', onMotionChange)
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      observer.disconnect()
      pageRequestRef.current += 1
      document.removeEventListener('visibilitychange', onVisibilityChange)
      motion.removeEventListener('change', onMotionChange)
    }
  }, [])

  const changePage = useCallback(async (nextPage) => {
    const request = ++pageRequestRef.current
    setPendingPage(nextPage)
    setFailedPage(null)
    try {
      const result = await queryClient.fetchQuery(homeJobsQuery(source, nextPage, filters))
      const lastPage = Math.max(1, Math.ceil((result.pagination?.total ?? result.jobs.length) / PAGE_LIMIT))
      if (request === pageRequestRef.current) setSelection({ mode, page: Math.min(nextPage, lastPage) })
    } catch {
      if (request === pageRequestRef.current) setFailedPage(nextPage)
    } finally {
      if (request === pageRequestRef.current) setPendingPage(null)
    }
  }, [mode, queryClient, source, filters])

  useEffect(() => {
    if (!jobsQuery.isSuccess || totalPages < 2) return
    const nextPage = page >= totalPages ? 1 : page + 1
    if (batchForPage(source, nextPage) !== batchForPage(source, page)) {
      void queryClient.prefetchQuery(homeJobsQuery(source, nextPage, filters))
    }
  }, [jobsQuery.isSuccess, page, source, totalPages, queryClient, filters])

  useEffect(() => {
    if (!isRotating) return undefined
    const timer = window.setInterval(() => {
      // A preview is portalled outside the grid; do not replace its underlying job.
      if (listingsRef.current?.querySelector('.home-job-title a[aria-expanded="true"]')) return
      void changePage(page >= totalPages ? 1 : page + 1)
    }, JOB_PAGE_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [isRotating, page, totalPages, changePage])

  const handleSearch = (event) => {
    event.preventDefault()
    navigate(searchUrl({ q: search.trim(), location: location === 'Remote' ? '' : location, job_type: location === 'Remote' ? 'remote' : '' }))
  }

  const selectMode = (nextMode) => {
    pageRequestRef.current += 1
    setPendingPage(null)
    setFailedPage(null)
    setSelection({ mode: nextMode, page: 1 })
  }

  const changeFilter = (nextFilter) => {
    selectMode(mode)
    setFilter(nextFilter)
  }

  const toggleFavorite = async (id) => {
    if (!session.isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/', search: '' } } })
      return
    }

    setFavoriteError('')
    try {
      await toggleFavoriteInStore(id)
    } catch {
      setFavoriteError('Không cập nhật được việc đã lưu. Vui lòng thử lại.')
    }
  }

  return (
    <div className="home-page">
      <a className="home-skip" href="#home-main">Đến nội dung chính</a>
      <PublicHeader session={session} activeNav="/search-jobs" containerClassName="home-container" />
      <main id="home-main">
        <section className="home-discover" aria-labelledby="home-title">
          <div className="home-container">
            <div className="home-intro">
              <h1 id="home-title">MYCODER - Kết nối đam mê, mở lối sự nghiệp IT</h1>
              <Link className="home-text-link home-employer" to="/employer-post-job">Đăng tin tuyển dụng <Icon>north_east</Icon></Link>
            </div>
            <form className="home-search" role="search" aria-label="Tìm việc làm" onSubmit={handleSearch}>
              <div className="home-search-field">
                <Icon>search</Icon>
                <div>
                  <label htmlFor="home-job-search">Vị trí hoặc kỹ năng</label>
                  <HomeSearchInput inputRef={searchInputRef} value={search} onChange={setSearch} reducedMotion={reduceHomeMotion} />
                </div>
                <button
                  type="button"
                  className="home-search-clear"
                  aria-label="Xoá từ khoá"
                  title="Xoá từ khoá"
                  disabled={!search}
                  onClick={() => {
                    setSearch('')
                    searchInputRef.current?.focus()
                  }}
                ><Icon>close</Icon></button>
              </div>
              <div className="home-search-field home-location">
                <Icon>location_on</Icon>
                <LocationSelect options={LOCATIONS} value={location} onChange={setLocation} />
              </div>
              <button type="submit" className="home-primary"><Icon>search</Icon> Tìm việc làm</button>
            </form>
            <div className={`home-showcase ${categories.length ? 'has-categories' : ''}`}>
              <HomeCategories categories={categories} />
              <HomeBanner />
            </div>
          </div>
        </section>

        <section
          ref={listingsRef}
          className="home-listings"
          aria-labelledby="home-jobs-title"
          aria-busy={jobsQuery.isPending || Boolean(pendingPage)}
          onFocusCapture={(event) => setIsJobsFocused(event.target.matches(':focus-visible'))}
          onKeyDown={() => setIsJobsFocused(true)}
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setIsJobsFocused(false)
          }}
        >
          <div className="home-container">
            <div className="home-section-heading">
              <h2 id="home-jobs-title">{mode === 'companies' ? 'Việc làm đang tuyển' : mode === 'latest' ? 'Việc làm mới nhất' : 'Việc làm nổi bật'}</h2>
              <div className="home-list-actions">
                <div className="home-list-modes" role="group" aria-label="Danh sách việc làm">
                  {[['companies', 'Đa dạng công ty'], ['latest', 'Mới nhất'], ...(featuredQuery.data?.jobs?.length ? [['featured', 'Nổi bật']] : [])].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={mode === value} onClick={() => selectMode(value)}>{label}</button>
                  ))}
                </div>
                <Link to="/search-jobs" className="home-text-link">Xem tất cả</Link>
              </div>
            </div>
            <HomeJobFilters
              dimension={filter.dimension}
              value={filter.value}
              locations={LOCATIONS}
              categories={categories}
              onDimensionChange={(dimension) => changeFilter({ dimension, value: '' })}
              onValueChange={(value) => changeFilter({ ...filter, value })}
            />
            <HomeJobTip />
            {jobsQuery.isPending ? (
              <div className="home-job-grid" aria-label="Đang tải việc làm">
                {Array.from({ length: PAGE_LIMIT }, (_, index) => (
                  <div key={index} className="home-job home-job-skeleton" aria-hidden="true"><span /><span /><span /></div>
                ))}
              </div>
            ) : visibleJobs.length > 0 ? (
              <div className="home-job-grid">
                {visibleJobs.map((job) => (
                  <JobCard key={job.id} job={job} isSaved={favoriteSet.has(job.id)} onSave={toggleFavorite} isPromoted={featuredQuery.data?.ids.has(job.id)} />
                ))}
              </div>
            ) : !jobsQuery.isError && <p className="home-status">Chưa có tin tuyển dụng trong danh sách này.</p>}
            {(jobsQuery.isError || failedPage) && (
              <div className="home-list-error">
                <p role="alert">Không tải được trang việc làm. Vui lòng thử lại.</p>
                <button type="button" className="home-secondary" disabled={jobsQuery.isFetching || Boolean(pendingPage)} onClick={() => failedPage ? changePage(failedPage) : jobsQuery.refetch()}><Icon>refresh</Icon> Thử lại</button>
              </div>
            )}
            {totalJobs > 0 && (
              <nav className="home-pagination" aria-label="Phân trang việc làm">
                <button
                  type="button"
                  aria-label="Trang việc làm trước"
                  title="Trang trước"
                  aria-disabled={page <= 1 || Boolean(pendingPage)}
                  onClick={() => {
                    if (page > 1 && !pendingPage) void changePage(page - 1)
                  }}
                ><Icon>chevron_left</Icon></button>
                <p className="home-pagination-count" aria-live={isRotating ? 'off' : 'polite'} aria-atomic="true">
                  <strong>{page}</strong><span> / {totalPages} trang</span>
                </p>
                <button
                  type="button"
                  aria-label="Trang việc làm tiếp theo"
                  title="Trang tiếp theo"
                  aria-disabled={page >= totalPages || Boolean(pendingPage)}
                  onClick={() => {
                    if (page < totalPages && !pendingPage) void changePage(page + 1)
                  }}
                ><Icon>chevron_right</Icon></button>
              </nav>
            )}
          </div>
        </section>

        <HomeSponsoredJobs />
        <HomeCategoryShowcase categories={showcaseCategories} />
        <HomeCompaniesShowcase categories={showcaseCategories} />
      </main>
      <FloatingQuickActions isAuthenticated={session.isAuthenticated} />
      {favoriteError && (
        <div className="home-favorite-error" role="alert">
          <p>{favoriteError}</p>
          <button type="button" aria-label="Đóng thông báo" onClick={() => setFavoriteError('')}><Icon>close</Icon></button>
        </div>
      )}
      <PublicFooter />
    </div>
  )
}
