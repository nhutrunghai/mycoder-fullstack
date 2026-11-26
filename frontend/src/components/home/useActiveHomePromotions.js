import { useQuery } from '@tanstack/react-query'
import { loadFeaturedJobs } from '../../data/apiClient.js'

async function loadActiveHomePromotions() {
  const jobs = new Map()
  let page = 1
  let hasNext = true

  // Latest-job responses omit promotions; use the complete active feed, not just its first page.
  while (hasNext) {
    const result = await loadFeaturedJobs({ page, limit: 50 })
    for (const job of result.jobs) jobs.set(job.id, job)
    hasNext = result.pagination?.has_next === true
    page += 1
  }

  return { jobs: [...jobs.values()] }
}

export default function useActiveHomePromotions() {
  return useQuery({
    queryKey: ['jobs', 'home', 'active-promotions'],
    queryFn: loadActiveHomePromotions,
    select: withIds,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: 1,
  })
}

function withIds({ jobs }) {
  return { jobs, ids: new Set(jobs.map((job) => job.id)) }
}
