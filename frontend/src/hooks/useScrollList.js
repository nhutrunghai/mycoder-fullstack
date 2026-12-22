import { useCallback, useEffect, useRef, useState } from 'react'

// The first page remains owned by the screen (including refresh after mutations).
// Later pages belong only to that first response and filter scope.
export default function useScrollList({ enabled, rows, pagination, scope, loadPage }) {
  const [extra, setExtra] = useState(null)
  const lock = useRef(null)
  const fetchRef = useRef(loadPage)
  useEffect(() => { fetchRef.current = loadPage }, [loadPage])
  useEffect(() => () => { lock.current = null }, [rows, scope])
  const state = enabled && extra?.base === rows && extra.scope === scope ? extra : null
  const next = (state?.page || 1) + 1
  const hasNext = enabled && Number(pagination?.page ?? 1) === 1 && rows?.length > 0 && next <= Number(pagination?.total_pages)
  const load = useCallback(async () => {
    if (!hasNext || lock.current) return
    const token = {}
    lock.current = token
    const before = { base: rows, scope, page: next - 1, rows: state?.rows || [] }
    setExtra({ ...before, busy: true })
    try {
      const batch = await fetchRef.current(next)
      if (lock.current !== token) return
      setExtra({ ...before, page: batch.length ? next : Number.MAX_SAFE_INTEGER, rows: [...before.rows, ...batch] })
    } catch {
      if (lock.current === token) setExtra({ ...before, error: true })
    } finally {
      if (lock.current === token) lock.current = null
    }
  }, [hasNext, rows, scope, next, state?.rows])
  const seen = new Set()
  const combined = state?.rows?.length ? [...rows, ...state.rows].filter(row => {
    const id = row._id || row.applicationId || row.id
    if (!id) return true
    if (seen.has(id)) return false
    seen.add(id)
    return true
  }) : rows
  return { rows: combined, busy: state?.busy, error: state?.error, retry: load,
    load: hasNext && !state?.busy && !state?.error ? load : undefined }
}
