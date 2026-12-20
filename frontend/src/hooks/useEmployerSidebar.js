import { useState } from 'react'

const KEY = 'mycoder-employer-sidebar-collapsed'

export default function useEmployerSidebar() {
  const [collapsed, setCollapsed] = useState(() => {
    try { return window.localStorage.getItem(KEY) === 'true' } catch { return false }
  })

  function toggle() {
    const next = !collapsed
    setCollapsed(next)
    try { window.localStorage.setItem(KEY, String(next)) } catch { /* Storage is optional. */ }
  }

  return [collapsed, toggle]
}
