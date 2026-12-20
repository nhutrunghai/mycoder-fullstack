import { useEffect, useState } from 'react'

const STORAGE_KEY = 'mycoder-dashboard-theme'

export default function useDashboardTheme(enabled = true) {
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === 'dark'
    } catch {
      return false
    }
  })

  useEffect(() => {
    if (!enabled) return
    try {
      window.localStorage.setItem(STORAGE_KEY, darkMode ? 'dark' : 'light')
    } catch {
      // Keep the selected theme for the current page when storage is unavailable.
    }
  }, [darkMode, enabled])

  return [darkMode, setDarkMode]
}
