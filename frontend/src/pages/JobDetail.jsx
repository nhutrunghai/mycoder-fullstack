import { Link, useNavigate, useParams } from 'react-router-dom'
import RichTextContent from '../components/RichTextContent.jsx'
import { useEffect, useMemo, useState } from 'react'
import Toast from '../components/Toast.jsx'
import LoginModal from '../components/auth/LoginModal.jsx'
import PublicHeader from '../components/layout/PublicHeader.jsx'
import PublicJobSearchBand from '../components/PublicJobSearchBand.jsx'
import PublicJobSearch from '../components/PublicJobSearch.jsx'
import { useJobSearchCategories } from '../components/jobSearchOptions.js'
import UserAvatar from '../components/UserAvatar.jsx'
import useCurrentUser from '../hooks/useCurrentUser.js'
import { useFavoriteStore } from '../stores/useFavoriteStore.js'
import { hasAccessToken } from '../config/api.js'
import { applyToJob, loadJobDetail, loadOtherJobDetails, loadSimilarJobs, loadUserUploadedCvs, searchPublicJobs, withdrawAppliedJob } from '../data/apiClient.js'
import './job-detail.css'
import { recordJobView } from '../data/apiClient.js'

function ReferenceIcon({ name, className }) {
  const iconProps = {
    className,
    fill: 'none',
    focusable: 'false',
    'aria-hidden': 'true',
  }

  if (name === 'income') {
    return <svg {...iconProps} viewBox="0 0 24 24"><path d="M4.5 7.5h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-12a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M16.5 12.25h3v2.5h-3a1.25 1.25 0 1 1 0-2.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="M4.75 7.5V6.25A1.75 1.75 0 0 1 6.5 4.5h9.25" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  }

  if (name === 'location') {
    return <svg {...iconProps} viewBox="0 0 44 44"><path d="M10 31.2361V38.382C10 39.1253 10.7823 39.6088 11.4472 39.2764L17.5528 36.2236C17.8343 36.0828 18.1657 36.0828 18.4472 36.2236L25.1056 39.5528C25.6686 39.8343 26.3314 39.8343 26.8944 39.5528L32.8944 36.5528C33.572 36.214 34 35.5215 34 34.7639V27.618C34 26.8747 33.2177 26.3912 32.5528 26.7236L26.4472 29.7764C26.1657 29.9172 25.8343 29.9172 25.5528 29.7764L18.4472 26.2236C18.1657 26.0828 17.8343 26.0828 17.5528 26.2236L11.1056 29.4472C10.428 29.786 10 30.4785 10 31.2361Z" fill="currentColor" opacity=".14" /><path d="M16 36.9998L11.4473 39.2762C10.7824 39.6086 10 39.125 10 38.3816V31.2361C10 30.4786 10.4279 29.7859 11.1055 29.4471L16 26.9998V36.9998ZM32.5527 26.7234C33.2176 26.391 34 26.8746 34 27.618V34.7635C34 35.521 33.572 36.2137 32.8945 36.5525L28 38.9998V28.9998L32.5527 26.7234Z" fill="currentColor" opacity=".22" /><path d="M22 33.2766C21.7226 33.2766 21.4629 33.1388 21.3047 32.9077C19.2608 29.9206 17.493 27.6306 16.0725 25.7905C12.8017 21.5536 11 19.2197 11 15.1503C11 9.00201 15.9346 4 22 4C28.0654 4 33 9.00201 33 15.1503C33 19.2155 31.1859 21.5672 27.8926 25.8363C26.4782 27.6697 24.7181 29.9514 22.6953 32.9077C22.5371 33.1388 22.2774 33.2766 22 33.2766Z" fill="currentColor" /><path d="M22 21C18.6916 21 16 18.3084 16 15C16 11.6916 18.6916 9 22 9C25.3084 9 28 11.6916 28 15C28 18.3084 25.3084 21 22 21Z" fill="white" /></svg>
  }

  if (name === 'experience') {
    return <svg {...iconProps} viewBox="0 0 44 44"><path d="M12.3984 19C12.3982 19.0257 12.3965 19.0515 12.3965 19.0772C12.3966 24.381 16.6962 28.6807 22 28.6807C27.3038 28.6807 31.6034 24.3809 31.6035 19.0772C31.6035 19.0515 31.6018 19.0257 31.6016 19H32V38.5733C31.9998 39.6881 30.8263 40.4136 29.8291 39.9151L22 36L14.1709 39.9151C13.1737 40.4136 12.0002 39.6881 12 38.5733V19H12.3984Z" fill="currentColor" opacity=".14" /><path d="M18.8093 5.7412C20.3335 3.47627 23.6665 3.47627 25.1907 5.7412C26.054 7.02405 27.6016 7.66511 29.1192 7.36845C31.7985 6.84468 34.1553 9.20142 33.6315 11.8807C33.3348 13.3983 33.9759 14.946 35.2587 15.8093C37.5237 17.3335 37.5237 20.6664 35.2587 22.1906C33.9759 23.0539 33.3348 24.6016 33.6315 26.1191C34.1553 28.7985 31.7985 31.1552 29.1192 30.6314C27.6016 30.3348 26.054 30.9758 25.1907 32.2587C23.6665 34.5236 20.3335 34.5236 18.8093 32.2587C17.946 30.9758 16.3984 30.3348 14.8808 30.6314C12.2015 31.1552 9.84474 28.7985 10.3685 26.1191C10.6652 24.6016 10.0241 23.0539 8.74126 22.1906C6.47633 20.6664 6.47633 17.3335 8.74126 15.8093C10.0241 14.946 10.6652 13.3983 10.3685 11.8807C9.84474 9.20142 12.2015 6.84468 14.8808 7.36845C16.3984 7.66511 17.946 7.02405 18.8093 5.7412Z" fill="currentColor" /><path d="M21.9995 10.0384C26.9912 10.0384 31.0383 14.0849 31.0386 19.0765C31.0386 24.0684 26.9914 28.1156 21.9995 28.1156C17.0079 28.1153 12.9614 24.0682 12.9614 19.0765C12.9617 14.085 17.008 10.0387 21.9995 10.0384ZM22.4487 13.2064C22.2653 12.8348 21.7347 12.8348 21.5513 13.2064L20.1235 16.099C20.0507 16.2465 19.9104 16.3487 19.7476 16.3724L16.5552 16.8363C16.1452 16.896 15.9811 17.4006 16.2778 17.6898L18.5884 19.9408C18.7061 20.0556 18.7596 20.2211 18.7319 20.3831L18.187 23.5628C18.117 23.9713 18.5458 24.283 18.9126 24.0902L21.7671 22.5892C21.9128 22.5126 22.0872 22.5126 22.2329 22.5892L25.0874 24.0902C25.4542 24.283 25.883 23.9713 25.813 23.5628L25.2681 20.3831C25.2404 20.221 25.2939 20.0556 25.4116 19.9408L27.7212 17.6898C28.0179 17.4006 27.8547 16.896 27.4448 16.8363L24.2524 16.3724C24.0896 16.3487 23.9483 16.2465 23.8755 16.099L22.4487 13.2064Z" fill="white" /><path d="M20.0002 36.9998L14.1711 39.9149C13.1739 40.4134 12.0004 39.688 12.0002 38.5731V32.9998L20.0002 36.9998ZM32.0002 38.5731C32 39.6879 30.8266 40.4134 29.8293 39.9149L24.1047 37.0516L32.0002 33.4998V38.5731Z" fill="currentColor" opacity=".22" /></svg>
  }

  if (name === 'company-size') {
    return <svg {...iconProps} viewBox="0 0 20 20"><path d="M18.333 17.5v-1.667c0-1.553-1.062-2.858-2.5-3.228M12.917 2.742a3.333 3.333 0 0 1 0 6.182M14.167 17.5c0-1.553 0-2.33-.254-2.942a3.75 3.75 0 0 0-1.804-1.804c-.613-.254-1.39-.254-2.943-.254H6.667c-1.554 0-2.33 0-2.943.254a3.75 3.75 0 0 0-1.804 1.804c-.254.613-.254 1.39-.254 2.943m9.583-11.667a3.333 3.333 0 1 1-6.666 0 3.333 3.333 0 0 1 6.666 0Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  if (name === 'industry') {
    return <svg {...iconProps} viewBox="0 0 20 20"><path d="m17.083 6.065-7.083 3.935m0 0L2.917 6.065M10 10v7.917m7.5-4.535V6.618c0-.286 0-.428-.042-.556a1.667 1.667 0 0 0-.178-.303c-.09-.099-.216-.168-.465-.307l-6.167-3.426a1.667 1.667 0 0 0-1.296-.222c-.125.026-.243.092-.48.222L3.186 5.452c-.25.139-.374.208-.465.307a1.667 1.667 0 0 0-.179.303c-.042.128-.042.27-.042.556v6.764c0 .286 0 .428.042.556.037.113.098.216.179.303.09.099.216.168.465.307l6.167 3.426c.236.131.354.197.48.223.11.022.224.022.335 0 .125-.026.243-.092.48-.223l6.167-3.426c.249-.139.374-.208.465-.307.08-.087.141-.19.178-.303.042-.128.042-.27.042-.556Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  if (name === 'time') {
    return <svg {...iconProps} viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" /><path d="M12 7.5V12l3 1.8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  if (name === 'website') {
    return <svg {...iconProps} viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" /><path d="M3.75 12h16.5M12 3.5c2.1 2.3 3.15 5.13 3.15 8.5S14.1 18.2 12 20.5C9.9 18.2 8.85 15.37 8.85 12S9.9 5.8 12 3.5Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  }

  if (name === 'level') {
    return <svg {...iconProps} viewBox="0 0 24 24"><path d="m17 9-5.434 5.434a.827.827 0 0 1-1.132 0l-1.868-1.868a.827.827 0 0 0-1.132 0L3 17m14-4V9h-4M7.8 21h8.4c1.68 0 2.52 0 3.162-.327a3 3 0 0 0 1.31-1.31C21 18.72 21 17.88 21 16.2V7.8c0-1.68 0-2.52-.328-3.162a3 3 0 0 0-1.31-1.31C18.72 3 17.88 3 16.2 3H7.8c-1.68 0-2.52 0-3.162.328a3 3 0 0 0-1.31 1.31C3 5.28 3 6.12 3 7.8v8.4c0 1.68 0 2.52.328 3.162a3 3 0 0 0 1.31 1.31C5.28 21 6.12 21 7.8 21Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  if (name === 'openings') {
    return <svg {...iconProps} viewBox="0 0 24 24"><path d="M23 19v-1.096a2.5 2.5 0 0 0-2.5-2.5h-.801M1 19v-1.096a2.5 2.5 0 0 1 2.5-2.5h.801m13.038 3.596v-1.601a3.5 3.5 0 0 0-3.5-3.5H10.16a3.5 3.5 0 0 0-3.5 3.5V19m14.132-9.477a2.023 2.023 0 1 1-2.861 2.861 2.023 2.023 0 0 1 2.861-2.861Zm-6.59-3.61a3.115 3.115 0 1 1-4.405 4.405 3.115 3.115 0 0 1 4.405-4.405Zm-8.134 3.61a2.023 2.023 0 1 1-2.861 2.861 2.023 2.023 0 0 1 2.861-2.861Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  if (name === 'work-mode') {
    return <svg {...iconProps} viewBox="0 0 24 24"><path d="M8 21V7c0-.93 0-1.395.102-1.776A4 4 0 0 1 10.224 3.1C10.605 3 11.07 3 12 3s1.395 0 1.776.102A4 4 0 0 1 15.898 5.224C16 5.605 16 6.07 16 7v14M5.2 21h13.6c1.12 0 1.68 0 2.108-.218a2 2 0 0 0 .874-.874C22 19.48 22 18.92 22 17.8v-7.6c0-1.12 0-1.68-.218-2.108a2 2 0 0 0-.874-.874C20.48 7 19.92 7 18.8 7H5.2c-1.12 0-1.68 0-2.108.218a2 2 0 0 0-.874.874C2 8.52 2 9.08 2 10.2v7.6c0 1.12 0 1.68.218 2.108a2 2 0 0 0 .874.874C3.52 21 4.08 21 5.2 21Z" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
  }

  return <svg {...iconProps} viewBox="0 0 20 20"><path d="M9.167 9.167h-4c-.934 0-1.4 0-1.757.181a1.667 1.667 0 0 0-.728.728c-.181.356-.181.823-.181 1.757V17.5m15 0V5.167c0-.934 0-1.4-.182-1.757a1.667 1.667 0 0 0-.728-.728c-.356-.182-.823-.182-1.757-.182h-3c-.933 0-1.4 0-1.757.182a1.667 1.667 0 0 0-.728.728c-.181.356-.181.823-.181 1.757V17.5m9.166 0H1.667m10.416-11.667h2.5m-2.5 3.334h2.5m-2.5 3.333h2.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
}

export default function JobDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const session = useCurrentUser()
  const { refreshSession } = session
  const favoriteIds = useFavoriteStore((state) => state.favoriteIds)
  const toggleFavoriteInStore = useFavoriteStore((state) => state.toggle)
  const [jobs, setJobs] = useState([])
  const [job, setJob] = useState(null)
  const [isLoadingJob, setIsLoadingJob] = useState(true)
  const [jobLoadError, setJobLoadError] = useState('')
  const visibleJobId = !session.isLoading && !isLoadingJob && job?.id === id ? id : null
  useEffect(() => {
    if (!visibleJobId) return
    let timer
    let sent = false
    function schedule() {
      clearTimeout(timer)
      if (!document.hidden && !sent) timer = setTimeout(() => {
        if (document.hidden) return
        sent = true
        recordJobView(visibleJobId).catch(() => {})
      }, 2000)
    }
    schedule()
    document.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', schedule)
    }
  }, [visibleJobId])
  const [keyword, setKeyword] = useState('')
  const [location, setLocation] = useState('')
  const searchCategories = useJobSearchCategories()
  const [searchCategoryId, setSearchCategoryId] = useState('')
  const [applyOpen, setApplyOpen] = useState(false)
  const [loginOpen, setLoginOpen] = useState(false)
  const [withdrawn, setWithdrawn] = useState(false)
  const [isWithdrawing, setIsWithdrawing] = useState(false)
  const [uploadedCvs, setUploadedCvs] = useState([])
  const [isLoadingCvs, setIsLoadingCvs] = useState(false)
  const [isApplying, setIsApplying] = useState(false)
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false)
  const [toast, setToast] = useState(null)
  const [applyForm, setApplyForm] = useState({
    cvId: '',
    fullName: '',
    email: '',
    phone: '',
    location: '',
    coverLetter: '',
    allowAiAnalysis: false,
    agreePolicy: false,
  })

  useEffect(() => {
    let active = true

    const loadJobs = async () => {
      setIsLoadingJob(true)
      setJobLoadError('')

      try {
        const jobData = await loadJobDetail(id)
        if (!active) return

        if (!jobData) {
          const fallbackJobs = await loadOtherJobDetails(id)
          if (!active) return
          setJob(null)
          setJobs(fallbackJobs || [])
          setJobLoadError('Không thể tải chi tiết công việc này hoặc tin đã không còn tồn tại.')
          return
        }

        const primaryCategoryId = jobData.categoryIds?.[0]
        let relatedJobs = []

        try {
          relatedJobs = await loadSimilarJobs(jobData.id, { limit: 6 })
        } catch {
          relatedJobs = []
        }

        if (primaryCategoryId) {
          if (!relatedJobs.length) {
            try {
              const relatedResult = await searchPublicJobs({
                category_id: primaryCategoryId,
                page: 1,
                limit: 6,
              })
              relatedJobs = (relatedResult.jobs || []).filter((item) => item.id !== jobData.id)
            } catch {
              relatedJobs = []
            }
          }
        }

        if (!relatedJobs.length) {
          relatedJobs = await loadOtherJobDetails(id)
        }

        if (!active) return
        setJob(jobData)
        setJobs([jobData, ...(relatedJobs || [])])
      } catch (error) {
        if (!active) return
        setJob(null)
        setJobs([])
        setJobLoadError(error?.message || 'Không thể tải chi tiết công việc lúc này.')
      } finally {
        if (active) setIsLoadingJob(false)
      }
    }

    loadJobs()

    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    if (!applyOpen) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [applyOpen])

  useEffect(() => {
    if (!applyOpen) return undefined

    let mounted = true
    setIsLoadingCvs(true)

    loadUserUploadedCvs({ redirectOnUnauthorized: false, throwOnError: true })
      .then((items) => {
        if (!mounted) return
        const activeItems = items.filter((item) => item.status !== 'deleted')
        setUploadedCvs(activeItems)
        setApplyForm((prev) => ({
          ...prev,
          cvId: prev.cvId || activeItems.find((item) => item.isDefault)?.id || activeItems[0]?.id || '',
        }))
      })
      .catch(async (error) => {
        if (!mounted) return
        if (!hasAccessToken()) {
          await refreshSession()
          if (!mounted) return
          setApplyOpen(false)
          setLoginOpen(true)
          return
        }
        setToast({ type: 'error', message: error.message || 'Không thể tải danh sách CV.' })
      })
      .finally(() => {
        if (mounted) setIsLoadingCvs(false)
      })

    return () => {
      mounted = false
    }
  }, [applyOpen, refreshSession])

  const otherJobs = useMemo(() => {
    if (!job) return []
    return jobs.filter((item) => item.id !== job.id)
  }, [jobs, job])

  const companyFacts = useMemo(() => {
    if (!job) return []

    return [
      { icon: 'company-size', label: 'Quy mô', value: job.companyFacts?.size || 'Đang cập nhật' },
      { icon: 'industry', label: 'Lĩnh vực', value: job.tags?.join(', ') || 'Đang cập nhật' },
      { icon: 'time', label: 'Thời gian', value: job.workMode || 'Đang cập nhật' },
      { icon: 'website', label: 'Website', value: job.companyFacts?.website || 'Đang cập nhật' },
    ]
  }, [job])

  const applicationStatus = job?.myApplication?.status || ''
  const hasApplied = Boolean(job?.myApplication)
  const alreadyWithdrawn = withdrawn || applicationStatus === 'withdrawn'
  const hasActiveApplication = hasApplied && !alreadyWithdrawn
  const actionJobId = job?.applyId || job?.backendId || job?.id
  const companyPath = job?.companyId && job.companyFacts?.verified ? `/companies/${job.companyId}` : null
  const isFavorite = favoriteIds.has(String(actionJobId || ''))
  const submitSearch = () => {
    const params = new URLSearchParams()
    if (searchCategoryId) {
      params.set('category_id', searchCategoryId)
      params.set('category_name', keyword)
    } else if (keyword.trim()) params.set('q', keyword.trim())
    if (location) params.set('location', location)
    const query = params.toString()
    navigate(query ? `/search-jobs?${query}` : '/search-jobs')
  }

  const handleApplyIntent = async () => {
    if (!session.isAuthenticated) {
      setLoginOpen(true)
      return
    }

    if (session.isLoading) {
      const currentProfile = await refreshSession({ force: false })
      if (!currentProfile) {
        setLoginOpen(true)
        return
      }
    }

    setApplyOpen(true)
  }

  const handleToggleFavorite = async () => {
    if (!actionJobId || isTogglingFavorite) return

    setIsTogglingFavorite(true)
    try {
      const saved = await toggleFavoriteInStore(actionJobId)
      setToast({
        type: 'success',
        message: saved ? 'Đã lưu tin vào danh sách yêu thích.' : 'Đã bỏ lưu tin.',
      })
    } catch (error) {
      setToast({
        type: 'error',
        message: !hasAccessToken() ? 'Vui lòng đăng nhập để lưu tin.' : error.message || 'Không thể cập nhật tin yêu thích.',
      })
    } finally {
      setIsTogglingFavorite(false)
    }
  }

  const handleInlineLoginSuccess = async (result) => {
    const currentProfile = await refreshSession({ force: true })
    if (!currentProfile) {
      throw new Error('Không thể xác nhận phiên đăng nhập. Vui lòng thử lại.')
    }

    setLoginOpen(false)
    setToast({ type: 'success', message: result?.message || 'Đăng nhập thành công.' })
    setApplyOpen(true)
  }

  const handleApplySubmit = async () => {
    if (!applyForm.cvId) {
      setToast({ type: 'error', message: 'Vui lòng chọn CV để ứng tuyển.' })
      return
    }

    if (!applyForm.agreePolicy) {
      setToast({ type: 'error', message: 'Vui lòng đồng ý với thỏa thuận sử dụng dữ liệu trước khi nộp hồ sơ.' })
      return
    }

    setIsApplying(true)
    try {
      const application = await applyToJob(
        actionJobId,
        {
          cvId: applyForm.cvId,
          coverLetter: applyForm.coverLetter,
          fullName: applyForm.fullName,
          email: applyForm.email,
          phone: applyForm.phone,
        },
        { redirectOnUnauthorized: false },
      )

      setJob((prev) =>
        prev
          ? {
              ...prev,
              status: 'Chờ duyệt',
              myApplication: {
                _id: application?._id,
                status: application?.status || 'submitted',
                applied_at: application?.applied_at || new Date().toISOString(),
                updated_at: application?.updated_at || new Date().toISOString(),
              },
            }
          : prev,
      )
      setWithdrawn(false)
      setApplyOpen(false)
      setToast({ type: 'success', message: 'Ứng tuyển thành công.' })
    } catch (error) {
      if (!hasAccessToken()) {
        await refreshSession()
        setApplyOpen(false)
        setLoginOpen(true)
        return
      }
      setToast({ type: 'error', message: error.message || 'Không thể nộp hồ sơ ứng tuyển.' })
    } finally {
      setIsApplying(false)
    }
  }

  if (isLoadingJob) {
    return <div className="min-h-screen bg-[#f3f7fb] p-10 text-center text-slate-600">Đang tải dữ liệu công việc...</div>
  }

  if (!job) {
    return (
      <div className="min-h-screen bg-[#f3f7fb] px-4 py-16 text-slate-900">
        <Toast toast={toast} onClose={() => setToast(null)} />
        <div className="mx-auto max-w-[720px] rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-[0_24px_60px_-45px_rgba(15,23,42,0.4)] sm:p-8">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600">
            <span className="material-symbols-outlined text-[28px]">error</span>
          </div>
          <h1 className="mt-4 text-[22px] font-black text-slate-950">Không mở được chi tiết công việc</h1>
          <p className="mt-2 text-[14px] leading-6 text-slate-600">
            {jobLoadError || 'Đã có lỗi khi tải thông tin công việc. Vui lòng thử lại từ danh sách job.'}
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              Quay lại
            </button>
            <Link
              to="/search-jobs"
              className="rounded-xl bg-[#007bff] px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-700"
            >
              Đến trang tìm việc
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="job-detail-page min-h-screen bg-[#f3f7fb] text-slate-900">
      <Toast toast={toast} onClose={() => setToast(null)} />
      <PublicHeader session={session} activeNav="/search-jobs" containerClassName="max-w-[1180px] px-4 sm:px-5" />

      <PublicJobSearchBand className="search-hero-enter">
          <PublicJobSearch
            keyword={keyword}
            onKeywordChange={(value) => { setKeyword(value); setSearchCategoryId('') }}
            categories={searchCategories}
            categoryId={searchCategoryId}
            onCategoryChange={(value) => {
              setSearchCategoryId(value)
              setKeyword(value ? searchCategories.find((option) => option.value === value)?.label || '' : '')
            }}
            location={location}
            onLocationChange={setLocation}
            onSearch={submitSearch}
          />
      </PublicJobSearchBand>

      <main className="job-detail-main mx-auto max-w-[1240px] px-4 py-4 sm:px-6 sm:py-5">
        <div className="mb-4 break-words text-sm font-medium text-slate-500 sm:mb-5">
          <Link to="/" className="text-[#2489d2] hover:underline">
            Trang chủ
          </Link>{' '}
          /{' '}
          <Link to="/search-jobs" className="text-[#2489d2] hover:underline">
            Việc làm
          </Link>{' '}
          / <span className="text-slate-700">{job.title}</span>
        </div>

        <div className="job-detail-layout grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="space-y-5">
            <section className="job-detail-card job-detail-overview-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="job-detail-overview-heading flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                <div className="job-detail-primary-copy flex-1">
                  <div className="job-detail-statuses mb-4 flex flex-wrap gap-2">
                    <span className="job-detail-status rounded-full bg-blue-50 px-3 py-1 text-xs font-bold uppercase text-blue-700">{job.status}</span>
                    <span className="job-detail-work-mode rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{job.workMode}</span>
                  </div>
                  <h1 className="job-detail-title max-w-4xl text-[22px] font-semibold leading-tight text-slate-950 sm:text-[25px]">{job.title}</h1>
                  <p className="job-detail-company-link mt-1.5 text-[16px] font-semibold text-slate-800">
                    {companyPath ? <Link to={companyPath}>{job.company}</Link> : job.company}
                  </p>
                  <p className="job-detail-summary mt-3 max-w-3xl text-[14px] leading-6 text-slate-600">{job.summary}</p>
                </div>
                <div className="job-detail-deadline w-full text-[13px] font-medium text-slate-600 lg:w-auto">
                  Hạn nộp hồ sơ
                  <p className="mt-1 text-[18px] font-semibold text-slate-900">{job.deadline}</p>
                </div>
              </div>

              <div className="job-detail-facts mt-5 grid gap-3 md:grid-cols-3">
                {[
                  { icon: 'income', label: 'Thu nhập', value: job.salary },
                  { icon: 'location', label: 'Địa điểm', value: job.location },
                  { icon: 'experience', label: 'Kinh nghiệm', value: job.experience },
                ].map((item) => (
                  <article key={item.label} className="job-detail-fact">
                    <span className="job-detail-fact-icon" aria-hidden="true">
                      <ReferenceIcon name={item.icon} className="h-[26px] w-[26px]" />
                    </span>
                    <div className="job-detail-fact-copy">
                      <p>{item.label}</p>
                      <strong>{item.value}</strong>
                    </div>
                  </article>
                ))}
              </div>

              <div className="job-detail-actions mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  onClick={() => {
                    if (hasActiveApplication) {
                      setIsWithdrawing(true)
                      withdrawAppliedJob(actionJobId, { redirectOnUnauthorized: false })
                        .then(() => {
                          setWithdrawn(true)
                          setJob((prev) => (prev ? { ...prev, status: 'Đã rút', myApplication: { ...prev.myApplication, status: 'withdrawn' } } : prev))
                        })
                        .catch((error) => {
                          if (!hasAccessToken()) {
                            void refreshSession()
                            setLoginOpen(true)
                            return
                          }
                          alert(error.message || 'Không thể rút hồ sơ.')
                        })
                        .finally(() => {
                          setIsWithdrawing(false)
                        })
                      return
                    }
                    void handleApplyIntent()
                  }}
                  disabled={isWithdrawing}
                  className={`job-detail-apply rounded-xl px-5 py-3 text-base font-bold text-white transition ${
                    hasActiveApplication ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[#007bff] hover:bg-blue-700'
                  } ${isWithdrawing ? 'cursor-default opacity-70' : ''}`}
                >
                  {!hasActiveApplication ? (
                    <svg
                      className="job-detail-apply-icon"
                      aria-hidden="true"
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m21.5 2.5-10.75 10.75" />
                      <path d="m21.5 2.5-6.85 19-3.9-8.25L2.5 9.35z" />
                    </svg>
                  ) : null}
                  {hasActiveApplication ? (isWithdrawing ? 'Đang rút...' : 'Rút hồ sơ') : alreadyWithdrawn ? 'Ứng tuyển lại' : 'Ứng tuyển ngay'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggleFavorite()}
                  disabled={isTogglingFavorite}
                  aria-pressed={isFavorite}
                  className={`job-detail-favorite inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border px-5 text-base font-semibold transition disabled:cursor-wait disabled:opacity-60 ${
                    isFavorite
                      ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                      : 'border-rose-500 bg-white text-rose-600 hover:bg-rose-50'
                  }`}
                >
                  <span className="material-symbols-outlined !text-[21px]" style={{ fontVariationSettings: isFavorite ? "'FILL' 1" : "'FILL' 0" }}>
                    {isFavorite ? 'favorite' : 'favorite_border'}
                  </span>
                  {isFavorite ? 'Đã lưu' : 'Lưu tin'}
                </button>
              </div>
            </section>

            <section className="job-detail-card job-detail-content-card rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="job-detail-section-heading">
                <h2>Chi tiết tin tuyển dụng</h2>
              </div>

              <div className="job-detail-skills">
                <h3>Công nghệ và kỹ năng</h3>
                <div className="flex flex-wrap gap-2">
                  {job.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-slate-100 px-3 py-1.5 text-[13px] font-medium text-slate-700">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="job-detail-description space-y-8">
                <section>
                  <h3>Mô tả công việc</h3>
                  <RichTextContent value={job.richDescription || job.responsibilities.join('\n')} className="text-[14px] leading-7 text-slate-700" />
                </section>

                <section>
                  <h3>Yêu cầu ứng viên</h3>
                  <RichTextContent value={job.richRequirements || job.requirements.join('\n')} className="text-[14px] leading-7 text-slate-700" />
                </section>

                <section>
                  <h3>Quyền lợi</h3>
                  <RichTextContent value={job.richBenefits || job.benefits.join('\n')} className="text-[14px] leading-7 text-slate-700" />
                </section>
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-[19px] font-semibold tracking-tight text-slate-950">Việc làm liên quan</h3>
                {job.categoryIds?.[0] ? (
                  <Link
                    to={`/search-jobs?category_id=${encodeURIComponent(job.categoryIds[0])}`}
                    className="text-sm font-bold text-[#007bff] hover:underline"
                  >
                    Xem thêm
                  </Link>
                ) : null}
              </div>

              <div className="space-y-3">
                {otherJobs.map((item) => (
                  <article key={item.id} className="soft-radius group border border-slate-100 bg-white p-5 shadow-sm transition hover:border-blue-200 hover:bg-blue-50/30 hover:shadow-md">
                    <div className="mb-4 flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <UserAvatar src={item.avatar} name={item.company} className="h-10 w-10 border border-slate-50" textClassName="text-xs" />
                        <div className="min-w-0">
                          <h4 className="truncate text-[14px] font-bold text-slate-800">{item.company}</h4>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {item.postedAt} / <span className="material-symbols-outlined !text-[11px]">location_on</span> {item.location}
                          </p>
                        </div>
                      </div>
                      <span className="material-symbols-outlined text-red-500 transition group-hover:text-red-600">favorite</span>
                    </div>

                    <Link to={`/job-detail/${item.id}`} className="mb-3 block text-[17px] font-bold text-slate-900 transition-colors group-hover:text-primary hover:text-primary">
                      {item.title}
                    </Link>

                    <div className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-[#28a745]">
                      <span className="material-symbols-outlined !text-[16px]">payments</span> {item.salary}
                    </div>

                    <p className="mb-3 text-[12px] leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-700">Yêu cầu:</span> {item.requirements || 'Đang cập nhật yêu cầu'}
                    </p>

                    <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex flex-wrap gap-2">
                        {(item.tags || item.skills || []).slice(0, 5).map((tag) => (
                          <span key={tag} className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-200">
                            {tag}
                          </span>
                        ))}
                      </div>
                      <Link to={`/job-detail/${item.id}`} className="inline-flex justify-center rounded-lg bg-[#007bff] px-3.5 py-2 text-[12px] font-bold text-white transition hover:bg-blue-700">
                        Xem chi tiết
                      </Link>
                    </div>
                  </article>
                ))}

                {!otherJobs.length ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-6 text-center text-sm font-semibold text-slate-500">
                    Chưa có việc làm liên quan phù hợp.
                  </div>
                ) : null}
              </div>
            </section>
          </div>

          <aside className="job-detail-sidebar space-y-4 xl:sticky xl:top-24">
            <section className="job-detail-card job-detail-company-card rounded-2xl border border-slate-200 bg-white p-5">
              <div className="job-detail-company-heading">
                <UserAvatar src={job.avatar} name={job.company} className="job-detail-company-logo" textClassName="text-lg" />
                <h2>{job.company}</h2>
              </div>
              <p className="job-detail-company-description mt-2 text-[13px] leading-6 text-slate-500">{job.companyDescription || 'Đang cập nhật thông tin công ty.'}</p>

              <div className="job-detail-company-facts mt-6 space-y-4">
                {companyFacts.map((item) => (
                  <div key={item.label} className="job-detail-sidebar-fact">
                    <ReferenceIcon name={item.icon} className="job-detail-sidebar-icon h-5 w-5" />
                    <div className="min-w-0 flex-1">
                      <p>{item.label}</p>
                      <strong>{item.value}</strong>
                    </div>
                  </div>
                ))}
              </div>
              {companyPath && (
                <Link to={companyPath} className="job-detail-company-cta mt-6 inline-flex items-center justify-center gap-1 text-sm font-semibold text-blue-700">
                  Xem hồ sơ công ty <span className="material-symbols-outlined !text-[18px]" aria-hidden="true">arrow_forward</span>
                </Link>
              )}
            </section>

            <section className="job-detail-card job-detail-general-card rounded-2xl border border-slate-200 bg-white p-5">
              <h2>Thông tin chung</h2>
              <div className="job-detail-general-facts space-y-4">
                {[
                  { icon: 'level', label: 'Cấp bậc', value: job.level },
                  { icon: 'openings', label: 'Số lượng tuyển', value: job.openings },
                  { icon: 'work-mode', label: 'Hình thức làm việc', value: job.workMode },
                  { icon: 'company-address', label: 'Địa chỉ công ty', value: job.companyFacts?.address || 'Đang cập nhật' },
                ].map((item) => (
                  <div key={item.label} className="job-detail-sidebar-fact">
                    <ReferenceIcon name={item.icon} className="job-detail-sidebar-icon h-5 w-5" />
                    <div className="min-w-0 flex-1">
                      <p>{item.label}</p>
                      <strong>{item.value}</strong>
                    </div>
                  </div>
                ))}
              </div>
            </section>

          </aside>
        </div>
      </main>

      {loginOpen ? (
        <LoginModal
          onClose={() => setLoginOpen(false)}
          onSuccess={handleInlineLoginSuccess}
        />
      ) : null}

      {applyOpen ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-900/45 p-3 sm:p-4">
          <div className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
              <div className="flex items-start justify-between gap-4">
                <h2 className="text-[19px] font-black leading-tight text-slate-900 sm:text-[22px]">
                  Ứng tuyển <span className="text-blue-600">{job.title}</span>
                  <p className="mt-1 text-[14px] font-bold text-blue-600">{job.company}</p>
                </h2>
                <button onClick={() => setApplyOpen(false)} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200 sm:h-11 sm:w-11">
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>
            </header>

            <div className="space-y-5 px-4 py-5 sm:px-6">
              <section>
                <h3 className="mb-3 flex items-center gap-2 text-[15px] font-black text-slate-900">
                  <span className="material-symbols-outlined text-blue-600">badge</span>
                  Chọn CV để ứng tuyển
                </h3>

                <div className="rounded-xl border border-blue-300 bg-[#f5f9ff] p-4">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                    <span className="material-symbols-outlined text-blue-600">radio_button_checked</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-semibold text-slate-700">Chọn CV đã tải lên trong thư viện của bạn.</p>
                      <p className="mt-1 text-[12px] text-slate-500">Hệ thống sẽ gửi CV này cùng thư giới thiệu cho nhà tuyển dụng.</p>
                    </div>
                    <Link to="/uploaded-cvs" className="w-full whitespace-nowrap rounded-lg bg-white px-4 py-2 text-center text-sm font-bold text-slate-700 shadow-sm hover:bg-slate-50 sm:ml-auto sm:w-auto">
                      Quản lý CV
                    </Link>
                  </div>

                  {isLoadingCvs ? (
                    <div className="rounded-lg border border-dashed border-blue-200 bg-white/70 px-4 py-3 text-[13px] font-semibold text-slate-500">
                      Đang tải danh sách CV...
                    </div>
                  ) : uploadedCvs.length ? (
                    <div className="mb-4 space-y-2">
                      {uploadedCvs.map((cv) => (
                        <label
                          key={cv.id}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 transition ${
                            applyForm.cvId === cv.id ? 'border-blue-400 bg-white shadow-sm' : 'border-slate-200 bg-white/70 hover:border-blue-300'
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block truncate text-[13px] font-semibold text-slate-800">{cv.title}</span>
                            <span className="mt-0.5 flex items-center gap-2 text-[12px] text-slate-500">
                              <span>{cv.fileType}</span>
                              {cv.isDefault ? <span className="rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-700">CV mặc định</span> : null}
                            </span>
                          </span>
                          <input
                            type="radio"
                            name="cvId"
                            value={cv.id}
                            checked={applyForm.cvId === cv.id}
                            onChange={(e) => setApplyForm((prev) => ({ ...prev, cvId: e.target.value }))}
                            className="h-4 w-4 shrink-0 accent-blue-600"
                          />
                        </label>
                      ))}
                    </div>
                  ) : (
                    <div className="mb-4 rounded-lg border border-dashed border-blue-200 bg-white/70 px-4 py-3">
                      <p className="text-[13px] font-semibold text-slate-700">Bạn chưa có CV nào trong hệ thống.</p>
                      <Link to="/uploaded-cvs" className="mt-2 inline-flex text-[13px] font-bold text-blue-600 hover:underline">
                        Upload CV trước khi ứng tuyển
                      </Link>
                    </div>
                  )}

                  <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-[14px] font-bold text-blue-600">Vui lòng nhập đầy đủ thông tin chi tiết:</p>
                    <p className="text-[12px] font-semibold text-rose-500">(*) Thông tin bắt buộc.</p>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="mb-1 block text-[13px] font-bold text-slate-700">Họ và tên *</label>
                      <input value={applyForm.fullName} onChange={(e) => setApplyForm((prev) => ({ ...prev, fullName: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-200 px-4 text-[13px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Họ tên hiển thị với NTD" />
                    </div>
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-[13px] font-bold text-slate-700">Email *</label>
                        <input value={applyForm.email} onChange={(e) => setApplyForm((prev) => ({ ...prev, email: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-200 px-4 text-[13px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Email hiển thị với NTD" />
                      </div>
                      <div>
                        <label className="mb-1 block text-[13px] font-bold text-slate-700">Số điện thoại *</label>
                        <input value={applyForm.phone} onChange={(e) => setApplyForm((prev) => ({ ...prev, phone: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-200 px-4 text-[13px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Số điện thoại hiển thị với NTD" />
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              <section>
                <label className="mb-2 block text-[15px] font-black text-slate-900">Địa điểm làm việc mong muốn *</label>
                <select value={applyForm.location} onChange={(e) => setApplyForm((prev) => ({ ...prev, location: e.target.value }))} className="h-11 w-full rounded-lg border border-slate-300 bg-white px-4 text-[13px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100">
                  <option value="">Chọn địa điểm bạn muốn làm việc</option>
                  <option value="TP.HCM">TP.HCM</option>
                  <option value="Hà Nội">Hà Nội</option>
                  <option value="Đà Nẵng">Đà Nẵng</option>
                </select>
              </section>

              <section>
                <h3 className="mb-2 flex items-center gap-2 text-[15px] font-black text-slate-900">
                  <span className="material-symbols-outlined text-blue-600">edit</span>
                  Thư giới thiệu
                </h3>
                <p className="mb-2 text-[13px] leading-6 text-slate-500">Một thư giới thiệu ngắn gọn, chỉn chu sẽ giúp bạn trở nên chuyên nghiệp và gây ấn tượng hơn với nhà tuyển dụng.</p>
                <textarea value={applyForm.coverLetter} onChange={(e) => setApplyForm((prev) => ({ ...prev, coverLetter: e.target.value }))} rows={4} className="w-full rounded-lg border border-slate-300 px-4 py-3 text-[13px] outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-100" placeholder="Viết giới thiệu ngắn gọn về bản thân và lý do bạn muốn ứng tuyển." />
              </section>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h4 className="mb-2 text-[15px] font-black text-rose-500">Lưu ý</h4>
                <ol className="ml-5 list-decimal space-y-2 text-[13px] leading-6 text-slate-700">
                  <li>Cẩn thận trong quá trình tìm việc và chủ động nghiên cứu thông tin công ty trước khi ứng tuyển.</li>
                  <li>Nếu gặp tin đăng nghi ngờ, vui lòng báo cáo ngay để được hỗ trợ kịp thời.</li>
                </ol>
              </section>

              <div className="space-y-3 border-t border-slate-200 pt-3">
                <label className="flex items-start gap-3 text-[13px] text-slate-700">
                  <input type="checkbox" checked={applyForm.allowAiAnalysis} onChange={(e) => setApplyForm((prev) => ({ ...prev, allowAiAnalysis: e.target.checked }))} className="mt-1 h-5 w-5 rounded border-slate-300" />
                  Cho phép hệ thống sử dụng công nghệ AI để phân tích độ phù hợp CV của bạn.
                </label>
                <label className="flex items-start gap-3 text-[13px] text-slate-700">
                  <input type="checkbox" checked={applyForm.agreePolicy} onChange={(e) => setApplyForm((prev) => ({ ...prev, agreePolicy: e.target.checked }))} className="mt-1 h-5 w-5 rounded border-slate-300" />
                  Tôi đã đọc và đồng ý với thỏa thuận sử dụng dữ liệu cá nhân của nhà tuyển dụng.
                </label>
              </div>

              <div className="flex flex-col-reverse gap-3 border-t border-slate-200 pt-4 sm:flex-row sm:justify-end">
                <button onClick={() => setApplyOpen(false)} disabled={isApplying} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-60">Hủy</button>
                <button
                  onClick={handleApplySubmit}
                  disabled={isApplying || isLoadingCvs || !uploadedCvs.length}
                  className="rounded-lg bg-[#007bff] px-5 py-2 text-sm font-bold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isApplying ? 'Đang nộp hồ sơ...' : 'Nộp hồ sơ ứng tuyển'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
