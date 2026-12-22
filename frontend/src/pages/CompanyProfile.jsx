import { useQuery } from '@tanstack/react-query'
import ListSizeControl from '../components/ListSizeControl.jsx'
import useScrollList from '../hooks/useScrollList.js'
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import PublicHeader from '../components/layout/PublicHeader.jsx'
import PublicFooter from '../components/layout/PublicFooter.jsx'
import UserAvatar from '../components/UserAvatar.jsx'
import JobPromotionBadge from '../components/home/JobPromotionBadge.jsx'
import LocationSelect from '../components/home/LocationSelect.jsx'
import { loadPublicCompany } from '../data/apiClient.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { useFavoriteStore } from '../stores/useFavoriteStore.js'
import { toSafeExternalUrl } from '../utils/safeUrl.js'
import './company-profile.css'

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

function formatLocationName(location) {
  const knownNames = {
    'ha noi': 'Hà Nội',
    'hai phong': 'Hải Phòng',
    'ho chi minh': 'TP. Hồ Chí Minh',
    'da nang': 'Đà Nẵng',
  }
  return knownNames[location.trim().toLocaleLowerCase('vi')] || location
}

function CompanyAbout({ description }) {
  const [expanded, setExpanded] = useState(false)
  const canCollapse = description.length > 550 || description.split('\n').length > 6
  return (
    <section id="company-overview" className="company-profile-about" aria-labelledby="company-about-title">
      <h2 id="company-about-title">Giới thiệu công ty</h2>
      {description ? (
        <>
          <p id="company-description" className={`company-profile-description${canCollapse && !expanded ? ' is-collapsed' : ''}`}>{description}</p>
          {canCollapse && (
            <button className="company-profile-text-button" type="button" aria-expanded={expanded} aria-controls="company-description" onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Thu gọn' : 'Xem thêm'} <Icon>{expanded ? 'expand_less' : 'expand_more'}</Icon>
            </button>
          )}
        </>
      ) : <p className="company-profile-description">Công ty chưa cập nhật nội dung giới thiệu.</p>}
    </section>
  )
}

function CompanyJobFilters({ keyword, location, locations, onSearch, isBusy }) {
  const [draftKeyword, setDraftKeyword] = useState(keyword)
  const [draftLocation, setDraftLocation] = useState(location)
  const locationOptions = [
    { value: '', label: 'Tất cả địa điểm' },
    ...(location && !locations.includes(location)
      ? [{ value: location, label: formatLocationName(location) }]
      : []),
    ...locations.map((item) => ({ value: item, label: formatLocationName(item) })),
  ]

  return (
    <form className="company-profile-filters" role="search" aria-label="Tìm việc tại công ty" onSubmit={(event) => {
      event.preventDefault()
      onSearch(draftKeyword.trim(), draftLocation)
    }}>
      <label className="company-profile-filter">
        <span className="company-profile-field-label">Vị trí hoặc kỹ năng</span>
        <span className="company-profile-field">
          <Icon>search</Icon>
          <input type="search" name="q" value={draftKeyword} maxLength={100} onChange={(event) => setDraftKeyword(event.target.value)} placeholder="Tên công việc, kỹ năng..." />
        </span>
      </label>
      <div className="company-profile-filter">
        <span className="company-profile-field-label">Địa điểm làm việc</span>
        <LocationSelect
          idPrefix="company-jobs-location"
          label="Địa điểm làm việc"
          labelClassName="company-profile-location-select-label"
          className="company-profile-location-select"
          triggerClassName="company-profile-location-trigger"
          showLocationIcon
          options={locationOptions}
          value={draftLocation}
          onChange={setDraftLocation}
        />
      </div>
      <button className="company-profile-primary" type="submit" disabled={isBusy}><Icon>search</Icon>Tìm kiếm</button>
    </form>
  )
}

function CompanyJob({ job, company, isFavorite, onFavorite, isSaving }) {
  return (
    <article className={`company-profile-job${job.isPromoted ? ' is-promoted' : ''}`}>
      <div className="company-profile-job-brand">
        <UserAvatar src={company.logo} name={company.name} className="company-profile-job-logo" />
        <JobPromotionBadge isPromoted={job.isPromoted} />
      </div>
      <div className="company-profile-job-main">
        {job.isPromoted && <p className="company-profile-promoted-label">Được quảng bá</p>}
        <div className="company-profile-job-heading">
          <h3><Link className="company-profile-job-title" to={`/job-detail/${job.id}`}>{job.title}</Link></h3>
        </div>
        <p className="company-profile-job-company">{company.name}</p>
        <div className="company-profile-job-details">
          <span><Icon>location_on</Icon>{job.location}</span>
          <span>{job.workMode}</span>
          <span>{job.experience}</span>
        </div>
        {job.skills.length > 0 && (
          <div className="company-profile-skills">
            {job.skills.slice(0, 4).map((skill) => <span key={skill}>{skill}</span>)}
          </div>
        )}
        <p className="company-profile-job-deadline">Hạn nộp: {job.deadline}</p>
      </div>
      <div className="company-profile-job-action">
        <strong>{job.salary}</strong>
        <div className="company-profile-job-action-buttons">
          <Link className="company-profile-apply" to={`/job-detail/${job.id}`}>
            Ứng tuyển
          </Link>
          <button className={`company-profile-save${isFavorite ? ' is-saved' : ''}`} type="button" disabled={isSaving} onClick={() => onFavorite(job.id)} aria-label={`${isFavorite ? 'Bỏ lưu' : 'Lưu'} việc ${job.title}`} aria-pressed={isFavorite} title={isFavorite ? 'Bỏ lưu việc làm' : 'Lưu việc làm'}>
            <Icon>{isFavorite ? 'favorite' : 'favorite_border'}</Icon>
          </button>
        </div>
      </div>
    </article>
  )
}

function CompanyCategoryFilters({ categories, selectedCategory, onSelect }) {
  return (
    <aside className="company-profile-category-filter" aria-label="Lọc theo ngành nghề">
      <h3>Ngành nghề</h3>
      <div className="company-profile-category-options">
        <button type="button" aria-pressed={!selectedCategory} onClick={() => onSelect('')}>
          Tất cả ngành nghề
        </button>
        {categories.length === 0 && <p className="company-profile-category-empty">Chưa có ngành nghề để lọc.</p>}
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            aria-pressed={selectedCategory === category.id}
            onClick={() => onSelect(category.id)}
          >
            {category.name}
          </button>
        ))}
      </div>
    </aside>
  )
}

function CompanyShare({ companyId, companyName }) {
  const inputRef = useRef(null)
  const [message, setMessage] = useState('')
  const profileOrigin = import.meta.env.DEV ? 'http://127.0.0.1:5185' : window.location.origin
  const profileUrl = `${profileOrigin}/companies/${encodeURIComponent(companyId)}`

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(profileUrl)
      setMessage('Đã sao chép liên kết.')
    } catch {
      inputRef.current?.focus()
      inputRef.current?.select()
      setMessage('Chưa thể sao chép tự động. Bạn có thể sao chép đường dẫn đã chọn.')
    }
  }

  return (
    <section className="company-profile-share" aria-labelledby="company-share-title">
      <h2 id="company-share-title">Chia sẻ công ty</h2>
      <label className="company-profile-share-label" htmlFor="company-share-url">Đường dẫn hồ sơ</label>
      <div className="company-profile-share-field">
        <input id="company-share-url" ref={inputRef} value={profileUrl} readOnly onFocus={(event) => event.target.select()} />
        <button type="button" onClick={copyLink} aria-label="Sao chép liên kết công ty" title="Sao chép liên kết"><Icon>{message.startsWith('Đã') ? 'check' : 'content_copy'}</Icon></button>
      </div>
      <p className="company-profile-share-feedback" role="status">{message}</p>
      <div className="company-profile-share-links">
        <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(profileUrl)}`} target="_blank" rel="noopener noreferrer">Facebook <Icon>open_in_new</Icon></a>
        <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(profileUrl)}`} target="_blank" rel="noopener noreferrer">LinkedIn <Icon>open_in_new</Icon></a>
        <a href={`mailto:?subject=${encodeURIComponent(companyName)}&body=${encodeURIComponent(profileUrl)}`}>Email <Icon>mail</Icon></a>
      </div>
    </section>
  )
}

export default function CompanyProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const routeLocation = useLocation()
  const [searchParams] = useSearchParams()
  const pageValue = Number(searchParams.get('page') || 1)
  const [size, setSize] = useState(8)
  const limit = size === 'all' ? 20 : size
  const page = Number.isSafeInteger(pageValue) && pageValue > 0 ? pageValue : 1
  const keyword = (searchParams.get('q') || '').trim().slice(0, 100)
  const location = (searchParams.get('location') || '').trim().slice(0, 200)
  const requestedCategoryId = (searchParams.get('category_id') || '').trim()
  const categoryId = /^[a-fA-F0-9]{24}$/.test(requestedCategoryId) ? requestedCategoryId : ''
  const session = useCurrentUser()
  const favoriteIds = useFavoriteStore((state) => state.favoriteIds)
  const toggleFavorite = useFavoriteStore((state) => state.toggle)
  const [savingId, setSavingId] = useState('')
  const [favoriteMessage, setFavoriteMessage] = useState('')
  const profileQuery = useQuery({
    queryKey: ['company', 'public', id, page, keyword, location, categoryId, limit],
    queryFn: () => loadPublicCompany(id, { page, limit, q: keyword, location, categoryId }),
    refetchOnWindowFocus: 'always',
    refetchOnMount: 'always',
    retry: (failureCount, error) => error.status !== 404 && failureCount < 1,
    placeholderData: (previous) => previous?.company.id === id ? previous : undefined,
  })
  const company = profileQuery.data?.company
  const jobs = profileQuery.data?.jobs || []
  const pagination = profileQuery.data?.pagination
  const activeTab = routeLocation.hash === '#company-jobs' ? 'jobs' : 'overview'
  const more = useScrollList({ enabled:size === 'all' && activeTab === 'jobs' && !profileQuery.isFetching && !profileQuery.isError, rows:jobs, pagination,
    scope:JSON.stringify([id,keyword,location,categoryId]), loadPage:async next => (await loadPublicCompany(id,{page:next,limit,q:keyword,location,categoryId})).jobs })
  const isChangingFilters = profileQuery.isPlaceholderData &&
    (profileQuery.data?.filters?.q !== keyword ||
      profileQuery.data?.filters?.location !== location ||
      profileQuery.data?.filters?.categoryId !== categoryId)
  const totalJobs = profileQuery.data?.totalJobs ?? 0
  const websiteInput = company?.website?.trim() || ''
  const websiteCandidate = /^https?:\/\//i.test(websiteInput)
    ? websiteInput
    : /^[\w.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(websiteInput) ? `https://${websiteInput}` : ''
  const externalUrl = websiteCandidate ? toSafeExternalUrl(websiteCandidate) : ''
  const website = /^https?:\/\//i.test(externalUrl) ? externalUrl : ''
  const websiteLabel = website ? new URL(website).hostname.replace(/^www\./, '') : ''
  const filtered = Boolean(keyword || location || categoryId)

  useEffect(() => { window.scrollTo(0, 0) }, [id])
  useEffect(() => {
    const previousTitle = document.title
    document.title = company?.name ? `${company.name} - MYCODER` : 'Hồ sơ công ty - MYCODER'
    return () => { document.title = previousTitle }
  }, [company?.name])

  function updateFilters(q, nextLocation, nextCategoryId = '', nextPage = 1) {
    const params = new URLSearchParams()
    if (q) params.set('q', q)
    if (nextLocation) params.set('location', nextLocation)
    if (nextCategoryId) params.set('category_id', nextCategoryId)
    if (nextPage > 1) params.set('page', String(nextPage))
    navigate({
      pathname: routeLocation.pathname,
      search: params.toString() ? `?${params.toString()}` : '',
      hash: '#company-jobs',
    }, { preventScrollReset: true })
  }

  function selectPage(nextPage) {
    updateFilters(keyword, location, categoryId, nextPage)
  }

  function selectTab(tab) {
    navigate({
      pathname: routeLocation.pathname,
      search: routeLocation.search,
      hash: tab === 'jobs' ? '#company-jobs' : '#company-overview',
    }, { preventScrollReset: true })
  }

  function handleTabKeyDown(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const nextTab = event.key === 'Home' ? 'overview'
      : event.key === 'End' ? 'jobs'
        : activeTab === 'jobs' ? 'overview' : 'jobs'
    selectTab(nextTab)
    requestAnimationFrame(() => document.getElementById(`company-${nextTab}-tab`)?.focus())
  }

  async function handleFavorite(jobId) {
    if (!session.isAuthenticated) {
      navigate('/login', { state: { from: { pathname: routeLocation.pathname, search: routeLocation.search } } })
      return
    }
    if (savingId) return
    setSavingId(jobId)
    setFavoriteMessage('')
    try {
      const saved = await toggleFavorite(jobId)
      setFavoriteMessage(saved ? 'Đã lưu việc làm.' : 'Đã bỏ lưu việc làm.')
    } catch (error) {
      setFavoriteMessage(error.message || 'Chưa thể lưu việc làm. Vui lòng thử lại.')
    } finally {
      setSavingId('')
    }
  }

  return (
    <div className="company-profile-page">
      <PublicHeader session={session} activeNav="/search-jobs" containerClassName="company-profile-container" />
      <main>
        {profileQuery.isPending ? (
          <div className="company-profile-container company-profile-state" role="status">Đang tải thông tin công ty...</div>
        ) : profileQuery.isError ? (
          <div className="company-profile-container company-profile-state">
            <h1>{profileQuery.error?.status === 404 ? 'Không tìm thấy công ty' : 'Chưa thể tải hồ sơ công ty'}</h1>
            <p>{profileQuery.error?.status === 404 ? 'Công ty này không tồn tại hoặc không còn khả dụng.' : 'Vui lòng thử lại sau.'}</p>
            {profileQuery.error?.status !== 404 && <button type="button" onClick={() => profileQuery.refetch()}>Thử lại</button>}
            <Link to="/search-jobs">Khám phá việc làm</Link>
          </div>
        ) : (
          <>
            <div className="company-profile-container">
              <nav className="company-profile-breadcrumb" aria-label="Đường dẫn">
                <Link to="/">Trang chủ</Link><Icon>chevron_right</Icon>
                <Link to="/search-jobs">Việc làm</Link><Icon>chevron_right</Icon>
                <span aria-current="page">{company.name}</span>
              </nav>
            </div>
            <section className="company-profile-intro" aria-labelledby="company-name">
              <div className="company-profile-cover" aria-hidden="true">{company.cover && <img src={company.cover} alt="" />}</div>
              <div className="company-profile-container company-profile-header-wrap">
                <div className="company-profile-header-card">
                  <div className="company-profile-identity">
                    <UserAvatar key={company.id} src={company.logo} name={company.name} className="company-profile-logo" textClassName="text-3xl" />
                    <div className="company-profile-identity-copy">
                      <p className="company-profile-eyebrow">Nhà tuyển dụng trên MYCODER</p>
                      <h1 id="company-name">{company.name}</h1>
                      <div className="company-profile-identity-meta">
                        {website && <a href={website} target="_blank" rel="noopener noreferrer"><Icon>link</Icon>{websiteLabel}</a>}
                        {company.verified && <span className="company-profile-verified"><Icon>verified</Icon>Đã xác minh</span>}
                      </div>
                    </div>
                    <button className="company-profile-primary" type="button" onClick={() => selectTab('jobs')}>Xem việc đang tuyển <Icon>arrow_downward</Icon></button>
                  </div>
                  <nav className="company-profile-tabs" aria-label="Nội dung hồ sơ công ty" role="tablist" onKeyDown={handleTabKeyDown}>
                    <button id="company-overview-tab" type="button" role="tab" tabIndex={activeTab === 'overview' ? 0 : -1} aria-selected={activeTab === 'overview'} aria-controls="company-overview-panel" onClick={() => selectTab('overview')}>Tổng quan</button>
                    <button id="company-jobs-tab" type="button" role="tab" tabIndex={activeTab === 'jobs' ? 0 : -1} aria-selected={activeTab === 'jobs'} aria-controls="company-jobs" onClick={() => selectTab('jobs')}>Việc đang tuyển <span>{totalJobs}</span></button>
                  </nav>
                </div>
              </div>
            </section>

            <div className="company-profile-container company-profile-columns">
              <div className="company-profile-main">
                {activeTab === 'overview' ? (
                  <div id="company-overview-panel" className="company-profile-overview" role="tabpanel" aria-labelledby="company-overview-tab">
                    <section className="company-profile-overview-panel">
                      <CompanyAbout key={`${company.id}-${company.description}`} description={company.description} />
                      <dl className="company-profile-overview-facts">
                        {[[company.industry, 'Lĩnh vực'], [company.size, 'Quy mô'], [company.founded, 'Thành lập']].filter(([value]) => value).map(([value, label]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                        <div><dt>Vị trí đang tuyển</dt><dd>{totalJobs}</dd></div>
                        <div><dt>Địa điểm tuyển dụng</dt><dd>{profileQuery.data.locations.length}</dd></div>
                        {company.verified && <div><dt>Trạng thái hồ sơ</dt><dd>Đã xác minh</dd></div>}
                      </dl>
                    </section>
                    {company.offices?.length > 0 && <section className="company-profile-overview-panel"><h2>Văn phòng làm việc</h2><ul>{[company.address, ...company.offices].filter(Boolean).map((office, i) => <li key={i}>{office}</li>)}</ul></section>}
                    {company.gallery?.length > 0 && <section className="company-profile-overview-panel"><h2>Hình ảnh văn phòng & Văn hóa</h2><div className="company-public-gallery">{company.gallery.map((photo, i) => <a key={photo.url} href={photo.url} target="_blank" rel="noopener noreferrer"><img src={photo.url} alt={`Không gian làm việc ${i + 1}`} loading="lazy" /></a>)}</div></section>}
                    <section className="company-profile-overview-jobs" aria-labelledby="company-overview-jobs-title">
                      <div className="company-profile-jobs-heading">
                        <h2 id="company-overview-jobs-title">Tin tuyển dụng <span>{totalJobs}</span></h2>
                        {totalJobs > 0 && <button className="company-profile-text-button" type="button" onClick={() => selectTab('jobs')}>Xem tất cả <Icon>arrow_forward</Icon></button>}
                      </div>
                      {favoriteMessage && <p className="company-profile-favorite-feedback" role="status">{favoriteMessage}</p>}
                      {jobs.length ? (
                        <div className="company-profile-job-list">
                          {jobs.slice(0, 3).map((job) => <CompanyJob key={job.id} job={job} company={company} isFavorite={favoriteIds.has(job.id)} onFavorite={handleFavorite} isSaving={Boolean(savingId)} />)}
                        </div>
                      ) : (
                        <div className="company-profile-empty">
                          <Icon>work_outline</Icon>
                          <h3>Chưa có vị trí đang tuyển</h3>
                          <p>Các cơ hội mới của công ty sẽ xuất hiện tại đây.</p>
                        </div>
                      )}
                    </section>
                  </div>
                ) : (
                  <section id="company-jobs" className="company-profile-jobs" aria-labelledby="company-jobs-title" aria-busy={profileQuery.isFetching}>
                    <div className="company-profile-jobs-heading">
                      <h2 id="company-jobs-title">Việc làm đang tuyển <span>{totalJobs}</span></h2>
                      <span className="company-profile-sort">Mới nhất trước</span>
                    </div>
                    <div className="company-profile-jobs-layout">
                      <CompanyCategoryFilters
                        categories={profileQuery.data.categories}
                        selectedCategory={categoryId}
                        onSelect={(nextCategoryId) => updateFilters(keyword, location, nextCategoryId)}
                      />
                      <div className="company-profile-jobs-results">
                        <CompanyJobFilters
                          key={`${id}-${keyword}-${location}`}
                          keyword={keyword}
                          location={location}
                          locations={profileQuery.data.locations}
                          isBusy={profileQuery.isFetching}
                          onSearch={(q, nextLocation) => updateFilters(q, nextLocation, categoryId)}
                        />
                        <div className="company-profile-results-summary">
                          <p role="status">{profileQuery.isPlaceholderData ? 'Đang tải kết quả...' : filtered ? `${pagination?.total ?? 0} việc làm phù hợp` : ''}</p>
                          {filtered && <button type="button" className="company-profile-text-button" onClick={() => updateFilters('', '')}>Xóa bộ lọc <Icon>close</Icon></button>}
                        </div>
                        {favoriteMessage && <p className="company-profile-favorite-feedback" role="status">{favoriteMessage}</p>}
                        {isChangingFilters ? <div className="company-profile-results-loading" role="status">Đang tìm việc làm phù hợp...</div> : jobs.length ? (
                          <div className={`company-profile-job-list${profileQuery.isPlaceholderData ? ' is-loading' : ''}`}>
                            {more.rows.map((job) => <CompanyJob key={job.id} job={job} company={company} isFavorite={favoriteIds.has(job.id)} onFavorite={handleFavorite} isSaving={Boolean(savingId)} />)}
                          </div>
                        ) : (
                          <div className="company-profile-empty">
                            <Icon>work_outline</Icon>
                            <h3>{filtered ? 'Chưa tìm thấy vị trí phù hợp' : pagination?.total ? 'Không có việc làm ở trang này' : 'Chưa có vị trí đang tuyển'}</h3>
                            <p>{filtered ? 'Thử từ khóa khác hoặc thay đổi bộ lọc.' : pagination?.total ? 'Quay về trang đầu để xem các vị trí đang tuyển.' : 'Bạn có thể quay lại sau để xem các cơ hội mới tại công ty.'}</p>
                            {filtered ? <button type="button" onClick={() => updateFilters('', '')}>Xóa bộ lọc</button> : pagination?.total > 0 && <button type="button" onClick={() => selectPage(1)}>Về trang đầu</button>}
                          </div>
                        )}
                        <ListSizeControl value={size} sizes={[8,15,20]} unit="tin" more={more} onChange={v=>{setSize(v);selectPage(1)}} />
                        {size !== 'all' && !isChangingFilters && pagination?.total_pages > 1 && (
                          <nav className="company-profile-pagination" aria-label="Phân trang việc làm">
                            <button type="button" aria-label="Trang trước" title="Trang trước" disabled={page <= 1 || profileQuery.isFetching} onClick={() => selectPage(page - 1)}><Icon>chevron_left</Icon></button>
                            <span>Trang {pagination.page} / {pagination.total_pages}</span>
                            <button type="button" aria-label="Trang sau" title="Trang sau" disabled={page >= pagination.total_pages || profileQuery.isFetching} onClick={() => selectPage(page + 1)}><Icon>chevron_right</Icon></button>
                          </nav>
                        )}
                      </div>
                    </div>
                  </section>
                )}
              </div>
              <aside className="company-profile-sidebar" aria-label="Địa điểm và chia sẻ công ty">
                {(company.address || (activeTab === 'jobs' && profileQuery.data.locations.length > 0)) && <section className="company-profile-location" aria-labelledby="company-location-title">
                  {company.address && <>
                    <h2 id="company-location-title">Địa điểm công ty</h2>
                    <div className="company-profile-address"><Icon>location_on</Icon><p>{company.address}</p></div>
                    <div className="company-profile-map">
                      <iframe
                        title={`Bản đồ địa điểm ${company.name}`}
                        src={`https://maps.google.com/maps?q=${encodeURIComponent(company.address)}&output=embed&z=15`}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        allowFullScreen
                      />
                      <a className="company-profile-map-link" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(company.address)}`} target="_blank" rel="noopener noreferrer">Mở trong Maps <Icon>open_in_new</Icon></a>
                    </div>
                  </>}
                  {activeTab === 'jobs' && profileQuery.data.locations.length > 0 && <div className="company-profile-locations" aria-labelledby="company-locations-title">
                    <h2 id="company-locations-title">Nơi đang tuyển</h2>
                    <ul>
                      {profileQuery.data.locations.map((place) => <li key={place}>
                        <button type="button" onClick={() => updateFilters('', place)}>{formatLocationName(place)}<Icon>arrow_forward</Icon></button>
                      </li>)}
                    </ul>
                  </div>}
                </section>}
                <CompanyShare key={company.id} companyId={company.id} companyName={company.name} />
              </aside>
            </div>
          </>
        )}
      </main>
      <PublicFooter />
    </div>
  )
}
