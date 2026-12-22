import { Link } from 'react-router-dom'
import { useRef, useState } from 'react'
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import PublicHeader from '../components/layout/PublicHeader.jsx'
import PublicFooter from '../components/layout/PublicFooter.jsx'
import PublicJobSlogan from '../components/PublicJobSlogan.jsx'
import PublicJobListCard from '../components/PublicJobListCard.jsx'
import JobPagination from '../components/JobPagination.jsx'
import ListSizeControl from '../components/ListSizeControl.jsx'
import useActiveHomePromotions from '../components/home/useActiveHomePromotions.js'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { useFavoriteStore } from '../stores/useFavoriteStore.js'
import { loadFavoriteJobs, loadSimilarFavoriteJobs } from '../data/apiClient.js'
import './favorites.css'

const PAGE_SIZE = 8

function JobsLoading() {
  return <div className="favorites-feedback" role="status">Đang tải việc làm...</div>
}

function JobsError({ onRetry }) {
  return (
    <div className="favorites-feedback" role="alert">
      <p>Chưa tải được danh sách việc làm.</p>
      <button type="button" onClick={onRetry}>Thử lại</button>
    </div>
  )
}

export default function Favorites() {
  const session = useCurrentUser()
  const queryClient = useQueryClient()
  const favoriteIds = useFavoriteStore((state) => state.favoriteIds)
  const favoriteOwner = useFavoriteStore((state) => state.ownerId)
  const favoriteLoading = useFavoriteStore((state) => state.isLoading)
  const toggleFavorite = useFavoriteStore((state) => state.toggle)
  const pendingRef = useRef(false)
  const [pendingId, setPendingId] = useState('')
  const [actionError, setActionError] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState(PAGE_SIZE)
  const listRef = useRef(null)
  const ownerId = String(session.profile?.id || session.profile?._id || '')
  const queryKey = ['favorites', ownerId]
  const favorites = useQuery({
    queryKey: [...queryKey, 'saved'],
    queryFn: loadFavoriteJobs,
    enabled: Boolean(ownerId),
  })
  const similar = useInfiniteQuery({
    queryKey: [...queryKey, 'similar'],
    queryFn: ({ pageParam }) => loadSimilarFavoriteJobs(pageParam, 3),
    initialPageParam: 1,
    getNextPageParam: (lastPage, pages) => lastPage.hasNext ? pages.length + 1 : undefined,
    enabled: Boolean(ownerId) && Boolean(favorites.data?.length),
  })
  const { data: promotions } = useActiveHomePromotions()
  const jobs = favorites.data || []
  const totalPages = size === 'all' ? 1 : Math.max(1, Math.ceil(jobs.length / size))
  const currentPage = Math.min(page, totalPages)
  const visibleJobs = size === 'all' ? jobs : jobs.slice((currentPage - 1) * size, currentPage * size)
  const relatedJobs = [...new Map((similar.data?.pages.flatMap((item) => item.jobs) || [])
    .filter((job) => !favoriteIds.has(job.id))
    .map((job) => [job.id, job])).values()]

  const updateFavorite = async (jobId) => {
    if (pendingRef.current) return
    pendingRef.current = true
    setPendingId(jobId)
    setActionError('')
    try {
      await toggleFavorite(jobId)
      await queryClient.invalidateQueries({ queryKey })
    } catch {
      setActionError('Chưa cập nhật được việc đã lưu. Bạn vui lòng thử lại.')
    } finally {
      pendingRef.current = false
      setPendingId('')
    }
  }

  const renderJob = (job, saved = false) => (
    <PublicJobListCard key={job.id} job={job} isFavorite={saved || favoriteIds.has(job.id)}
      isPromoted={promotions?.ids?.has(job.id) || job.isSponsored}
      onToggleFavorite={updateFavorite} busy={Boolean(pendingId) || favoriteLoading || favoriteOwner !== ownerId} showSavedDate={saved} />
  )

  return (
    <div className="favorites-page">
      <PublicHeader session={session} activeAccountPath="/favorites" containerClassName="max-w-[1180px] px-4 sm:px-5" />
      <main>
        <PublicJobSlogan />
        <div className="favorites-layout">
          <div className="favorites-content">
            <section ref={listRef} className="favorites-section" aria-labelledby="favorites-title">
              <h1 id="favorites-title">Danh sách <strong>{favorites.isPending ? '' : jobs.length}</strong> việc làm đã lưu</h1>
              {actionError && <p role="alert" className="favorites-action-error">{actionError}</p>}
              {favorites.isPending ? <JobsLoading /> : favorites.isError ? <JobsError onRetry={() => favorites.refetch()} /> : (
                <>
                  <div className="favorites-job-list">{visibleJobs.map((job) => renderJob(job, true))}</div>
                  {!jobs.length && (
                    <div className="favorites-empty">
                      <span className="material-symbols-outlined" aria-hidden="true">favorite</span>
                      <h2>Chưa có việc làm đã lưu</h2>
                      <p>Cơ hội tiếp theo đang chờ bạn khám phá.</p>
                      <Link to="/search-jobs">Khám phá việc làm <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></Link>
                    </div>
                  )}
                  <ListSizeControl value={size} sizes={[8,15,20]} unit="việc" onChange={value => {setSize(value);setPage(1)}} />
                  {totalPages > 1 && <JobPagination page={currentPage} totalPages={totalPages} label="Phân trang việc làm đã lưu"
                    onPageChange={(next) => {
                      setPage(next)
                      listRef.current?.scrollIntoView({ block: 'start' })
                    }} />}
                </>
              )}
            </section>
            {!favorites.isError && jobs.length > 0 && (
              <section className="favorites-section" aria-labelledby="similar-jobs-title">
                <h2 id="similar-jobs-title">Việc làm tương tự việc bạn đã lưu</h2>
                {similar.isPending ? <JobsLoading /> : similar.isError && !relatedJobs.length
                  ? <JobsError onRetry={() => similar.refetch()} />
                  : (
                    <>
                      <div className="favorites-job-list">{relatedJobs.map((job) => renderJob(job))}</div>
                      {!relatedJobs.length && <p className="favorites-feedback">Hiện chưa có thêm việc làm cùng lĩnh vực đang tuyển.</p>}
                      {similar.isFetchNextPageError && <JobsError onRetry={() => similar.fetchNextPage()} />}
                      {similar.hasNextPage && (
                        <button type="button" className="favorites-load-more" onClick={() => similar.fetchNextPage()} disabled={similar.isFetching}>
                          {similar.isFetchingNextPage ? 'Đang tải...' : 'Xem thêm'}
                          <span className="material-symbols-outlined" aria-hidden="true">expand_more</span>
                        </button>
                      )}
                    </>
                  )}
              </section>
            )}
          </div>
          <aside className="favorites-sidebar" aria-label="MYCODER AI Agent">
            <Link className="favorites-chat-banner" to="/ai-agent">
              <img
                src="/images/mycoder-chatbot-banner.png"
                alt="Chat cùng MYCODER. Tìm việc đúng mình. Trò chuyện ngay với chatbot để tìm cơ hội IT phù hợp."
                width="1724"
                height="2464"
              />
            </Link>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  )
}
