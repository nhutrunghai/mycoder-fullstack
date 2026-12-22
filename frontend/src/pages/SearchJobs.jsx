import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import JobPagination from '../components/JobPagination.jsx'
import ListSizeControl from '../components/ListSizeControl.jsx'
import useScrollList from '../hooks/useScrollList.js'
import PublicJobListCard from '../components/PublicJobListCard.jsx'
import useActiveHomePromotions from '../components/home/useActiveHomePromotions.js'
import PublicHeader from '../components/layout/PublicHeader.jsx'
import PublicFooter from '../components/layout/PublicFooter.jsx'
import PublicJobSearchBand from '../components/PublicJobSearchBand.jsx'
import PublicJobSearch from '../components/PublicJobSearch.jsx'
import LocationSelect from '../components/home/LocationSelect.jsx'
import { jobSearchTypes, useJobSearchCategories } from '../components/jobSearchOptions.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { useFavoriteStore } from '../stores/useFavoriteStore.js'
import { searchPublicJobs } from '../data/apiClient.js'
import { queryKeys } from '../lib/queryKeys.js'
import './search-jobs.css'

const levelOptions = [
  { label: 'Tất cả', value: '' },
  { label: 'Intern', value: 'intern' },
  { label: 'Fresher', value: 'fresher' },
  { label: 'Junior', value: 'junior' },
  { label: 'Middle', value: 'middle' },
  { label: 'Senior', value: 'senior' },
  { label: 'Lead', value: 'lead' },
  { label: 'Manager', value: 'manager' },
]

const salaryOptions = [
  { label: 'Tất cả mức lương', value: '' },
  { label: 'Dưới 15 triệu', value: 'under-15' },
  { label: '15 - 25 triệu', value: '15-to-25' },
  { label: 'Từ 25 triệu', value: '25-plus' },
  { label: 'Thương lượng', value: 'negotiable' },
]

const postedTimeOptions = [
  { label: 'Tất cả', value: '' },
  { label: '24 giờ qua', value: '1' },
  { label: '3 ngày qua', value: '3' },
  { label: '7 ngày qua', value: '7' },
  { label: '14 ngày qua', value: '14' },
  { label: '30 ngày qua', value: '30' },
]

const VISIBLE_CATEGORIES = 6
const suggestedKeywords = ['frontend developer', 'backend developer', 'manual tester', 'devops engineer', 'business analyst']
const sortOptions = [
  { label: 'Search by AI', value: 'relevance' },
  { label: 'Ngày đăng', value: 'published_at' },
  { label: 'Ngày cập nhật', value: 'updated_at' },
  { label: 'Lương cao đến thấp', value: 'salary_desc' },
  { label: 'Cần tuyển gấp', value: 'urgent' },
]

function FilterRadioGroup({ label, name, value, options, onChange, compact = false, children }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-bold text-slate-800">{label}</legend>
      <div className={compact ? 'grid grid-cols-2 gap-x-3' : 'grid'}>
        {options.map((option) => (
          <label key={option.value} className="flex min-h-8 cursor-pointer items-center gap-2.5 py-1 text-sm text-slate-700 hover:text-blue-700 has-[:checked]:font-semibold has-[:checked]:text-blue-800">
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="h-4 w-4 shrink-0 border-slate-400 text-blue-700 focus:ring-blue-600" />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  )
}

function ResultsSearch({ initialKeyword, queryIdentity, ...props }) {
  const [draft, setDraft] = useState({ queryIdentity, keyword: initialKeyword })
  if (draft.queryIdentity !== queryIdentity) {
    setDraft({ queryIdentity, keyword: initialKeyword })
  }
  return <PublicJobSearch
    keyword={draft.keyword}
    onKeywordChange={(keyword) => setDraft({ queryIdentity, keyword })}
    {...props}
  />
}

export default function SearchJobs() {
  const navigate = useNavigate()
  const session = useCurrentUser()
  const { data: promotions } = useActiveHomePromotions()
  const favoriteIds = useFavoriteStore((state) => state.favoriteIds)
  const toggleFavoriteInStore = useFavoriteStore((state) => state.toggle)
  const [searchParams, setSearchParams] = useSearchParams()
  const [showAllCategories, setShowAllCategories] = useState(false)
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const [size, setSize] = useState(10)

  const searchFilters = useMemo(() => ({
    q: String(searchParams.get('q') || '').trim(),
    location: String(searchParams.get('location') || '').trim(),
    job_type: String(searchParams.get('job_type') || '').trim(),
    level: String(searchParams.get('level') || '').trim(),
    category_id: String(searchParams.get('category_id') || '').trim(),
    salary_band: String(searchParams.get('salary_band') || '').trim(),
    posted_within_days: String(searchParams.get('posted_within_days') || '').trim(),
    search_in: ['title', 'company', 'both'].includes(searchParams.get('search_in')) ? searchParams.get('search_in') : 'title',
    sort_by: ['relevance', 'published_at', 'updated_at', 'salary_desc', 'urgent'].includes(searchParams.get('sort_by'))
      ? searchParams.get('sort_by')
      : 'relevance',
    page: Number(searchParams.get('page') || 1),
    limit: size === 'all' ? 20 : size,
  }), [searchParams, size])

  const categoryOptions = useJobSearchCategories()

  const { data: searchResult, isPending, isFetching, error: searchQueryError, refetch } = useQuery({
    queryKey: queryKeys.jobs.search(searchFilters),
    queryFn: () => searchPublicJobs(searchFilters),
  })

  const pagination = searchResult?.pagination || null
  const more = useScrollList({ enabled:size === 'all' && !isFetching && !searchQueryError, rows:searchResult?.jobs || [], pagination, scope:JSON.stringify(searchFilters),
    loadPage:async next => (await searchPublicJobs({...searchFilters,page:next})).jobs })
  const filteredJobs = more.rows
  const isSearching = isPending || isFetching
  const searchError = searchQueryError?.message || ''
  const page = Number(pagination?.page || searchParams.get('page') || 1)
  const limit = Number(pagination?.limit || 10)
  const totalResults = Number(pagination?.total ?? filteredJobs.length)
  const totalPages = Math.max(1, Number(pagination?.total_pages || Math.ceil(totalResults / limit) || 1))
  const categoryName = searchFilters.category_id
    ? searchParams.get('category_name') || categoryOptions.find((option) => option.value === searchFilters.category_id)?.label || ''
    : ''
  const initialKeyword = searchFilters.q || categoryName
  const visibleCategories = showAllCategories ? categoryOptions : categoryOptions.filter(
    (option, index) => index < VISIBLE_CATEGORIES || option.value === searchFilters.category_id,
  )

  const updateSearchParams = (changes) => {
    const next = Object.fromEntries(searchParams.entries())
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next[key] = String(value)
      else delete next[key]
    })
    next.page = '1'
    setSearchParams(next)
  }

  const submitSearch = (value) => {
    const keyword = value.trim()
    if (keyword === initialKeyword) {
      if (page !== 1) updateSearchParams({})
      else if (!isFetching) void refetch()
      return
    }
    updateSearchParams({ q: keyword, category_id: '', category_name: '' })
  }
  const selectCategory = (categoryId) => {
    const category = categoryOptions.find((item) => item.value === categoryId)
    updateSearchParams({
      category_id: categoryId,
      category_name: categoryId ? category?.label || '' : '',
      ...(categoryId ? { q: '' } : {}),
    })
  }
  const resetFilters = () => {
    setSearchParams({ page: '1' })
  }
  const goToPage = (nextPage) => {
    const boundedPage = Math.min(Math.max(1, nextPage), totalPages)
    const next = Object.fromEntries(searchParams.entries())
    next.page = String(boundedPage)
    setSearchParams(next)
  }
  const toggleFavorite = (jobId) => {
    if (!session.isAuthenticated) {
      navigate('/login', { state: { from: { pathname: '/search-jobs', search: `?${searchParams.toString()}` } } })
      return
    }
    void toggleFavoriteInStore(jobId).catch((error) => console.error('Failed to update favorite job', error))
  }

  const hasFilters = ['q', 'category_id', 'location', 'job_type', 'level', 'salary_band', 'posted_within_days']
    .some((key) => Boolean(searchFilters[key])) ||
    searchFilters.search_in !== 'title' ||
    searchFilters.sort_by !== 'relevance'

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-slate-900">
      <PublicHeader session={session} activeNav="/search-jobs" containerClassName="max-w-[1180px] px-4 sm:px-5" />

      <main>
        <h1 className="sr-only">Tìm việc làm</h1>
        <PublicJobSearchBand>
          <ResultsSearch
              queryIdentity={JSON.stringify([searchFilters.q, searchFilters.category_id, categoryName])}
              initialKeyword={initialKeyword}
              isSearching={isSearching}
              onSearch={submitSearch}
              onKeywordClear={() => submitSearch('')}
              categories={categoryOptions}
              categoryId={searchFilters.category_id}
              onCategoryChange={selectCategory}
              location={searchFilters.location}
              onLocationChange={(value) => updateSearchParams({ location: value })}
          />
        </PublicJobSearchBand>

        <section className="mx-auto grid w-full max-w-[1180px] grid-cols-1 gap-x-7 gap-y-6 px-4 pb-10 pt-6 sm:px-5 lg:grid-cols-[246px_minmax(0,1fr)]">
          <aside aria-label="Bộ lọc nâng cao">
            <div className="mb-3 flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="hidden items-center gap-2 text-base font-extrabold text-slate-900 lg:flex">
                <span className="material-symbols-outlined text-[20px] text-blue-700" aria-hidden="true">filter_alt</span>
                Lọc nâng cao
              </h2>
              <button type="button" className="inline-flex min-h-10 items-center gap-2 font-bold lg:hidden" aria-expanded={filtersExpanded} aria-controls="advanced-job-filters" onClick={() => setFiltersExpanded((open) => !open)}>
                <span className="material-symbols-outlined text-blue-700" aria-hidden="true">tune</span>
                Lọc nâng cao
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{filtersExpanded ? 'expand_less' : 'expand_more'}</span>
              </button>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-9 text-xs font-bold text-blue-700 transition hover:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                >
                  Xóa lọc
                </button>
              )}
            </div>
            <div id="advanced-job-filters" className={`${filtersExpanded ? 'block' : 'hidden'} divide-y divide-slate-200 lg:block`}>
              <div className="pb-4">
                <FilterRadioGroup label="Mức lương" name="salary-band" value={searchFilters.salary_band} onChange={(value) => updateSearchParams({ salary_band: value })} options={salaryOptions} />
              </div>
              <div className="py-4">
                <FilterRadioGroup label="Cấp bậc" name="job-level" value={searchFilters.level} onChange={(value) => updateSearchParams({ level: value })} options={levelOptions} compact />
              </div>
              <div className="py-4">
                <FilterRadioGroup label="Thời điểm đăng" name="posted-within" value={searchFilters.posted_within_days} onChange={(value) => updateSearchParams({ posted_within_days: value })} options={postedTimeOptions} compact />
              </div>
              <div className="py-4">
                <FilterRadioGroup label="Hình thức làm việc" name="job-type-filter" value={searchFilters.job_type} onChange={(value) => updateSearchParams({ job_type: value })} options={jobSearchTypes} />
              </div>
              <div className="py-4">
                <FilterRadioGroup label="Lĩnh vực" name="category-filter" value={searchFilters.category_id} onChange={selectCategory} options={visibleCategories}>
                  {categoryOptions.length > VISIBLE_CATEGORIES && (
                    <button type="button" onClick={() => setShowAllCategories((shown) => !shown)} className="mt-1 min-h-9 text-sm font-semibold text-blue-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700">
                      {showAllCategories ? 'Thu gọn' : 'Xem thêm lĩnh vực'}
                    </button>
                  )}
                </FilterRadioGroup>
              </div>
            </div>
          </aside>

          <div className="min-w-0">
          <div className="search-result-controls mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Tìm kiếm theo">
              <span className="mr-1 text-sm font-medium text-slate-700">Tìm kiếm theo:</span>
              {[
                { value: 'title', label: 'Tên việc làm' },
                { value: 'company', label: 'Tên công ty' },
                { value: 'both', label: 'Cả hai' },
              ].map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={searchFilters.search_in === option.value}
                  onClick={() => updateSearchParams({ search_in: option.value })}
                  className="search-scope-option"
                >
                  {searchFilters.search_in === option.value && <span className="material-symbols-outlined" aria-hidden="true">check</span>}
                  {option.label}
                </button>
              ))}
            </div>
            <div className="search-sort-control">
              <span className="flex shrink-0 items-center gap-1.5">
                <span className="material-symbols-outlined text-[18px] text-slate-600" aria-hidden="true">sort</span>
                Sắp xếp theo:
              </span>
              <LocationSelect
                idPrefix="search-sort"
                label="Sắp xếp kết quả tìm kiếm"
                labelClassName="sr-only"
                className="search-sort-dropdown"
                triggerClassName="search-sort-select"
                options={sortOptions}
                value={searchFilters.sort_by}
                onChange={(value) => updateSearchParams({ sort_by: value })}
              />
            </div>
          </div>
          <div className="mb-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900" aria-live="polite">{isSearching ? 'Đang tìm việc làm…' : `${totalResults} việc làm phù hợp`}</h2>
            </div>
            <div aria-label="Từ khóa gợi ý" className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span className="font-semibold">Gợi ý:</span>
              {suggestedKeywords.map((item) => <button key={item} type="button" className="min-h-6 hover:text-blue-700 hover:underline" onClick={() => submitSearch(item)}>{item}</button>)}
            </div>
          </div>

          {isSearching && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center"><div className="mx-auto h-7 w-7 animate-spin rounded-full border-2 border-blue-100 border-t-blue-600" /><p className="mt-3 text-sm font-semibold text-slate-700">Đang cập nhật việc làm phù hợp...</p></div>}
          {!isSearching && searchError && <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm font-semibold text-rose-700">{searchError}</div>}

          {!isSearching && !searchError && (
            <div className="space-y-3">
              {filteredJobs.map((job) => {
                const isPromoted = promotions?.ids?.has(job.id) || job.isSponsored
                const isFavorite = favoriteIds.has(job.id)
                return (
                  <PublicJobListCard key={job.id} job={job} isPromoted={isPromoted} isFavorite={isFavorite} onToggleFavorite={toggleFavorite} />
                )
              })}

              {!filteredJobs.length && <div className="rounded-xl border border-slate-200 bg-white p-8 text-center"><span className="material-symbols-outlined text-[32px] text-slate-400" aria-hidden="true">search_off</span><h3 className="mt-2 text-base font-bold text-slate-800">Chưa tìm thấy việc làm phù hợp</h3><p className="mt-1 text-sm text-slate-500">Thử đổi từ khóa hoặc bỏ bớt một vài bộ lọc để mở rộng kết quả.</p><button type="button" onClick={resetFilters} className="mt-4 min-h-10 rounded-lg border border-slate-200 px-4 text-sm font-bold text-slate-700 transition hover:bg-slate-50">Đặt lại tìm kiếm</button></div>}
            </div>
          )}

          <ListSizeControl value={size} sizes={[10,15,20]} unit="tin" more={more} onChange={v=>{setSize(v);updateSearchParams({})}} />
          {size !== 'all' && !isSearching && !searchError && filteredJobs.length > 0 && (
            <JobPagination page={page} totalPages={totalPages} onPageChange={goToPage} isBusy={isSearching} label="Phân trang kết quả tìm kiếm" />
          )}
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  )
}
