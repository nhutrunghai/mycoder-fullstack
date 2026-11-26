import { useState } from 'react'

const DISMISSED_KEY = 'mycoder:home:job-preview-tip-dismissed'

export default function HomeJobTip() {
  const [isDismissed, setIsDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISSED_KEY) === '1'
    } catch {
      return false
    }
  })

  const dismiss = () => {
    setIsDismissed(true)
    try {
      window.localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      // Dismiss for this visit even when browser storage is unavailable.
    }
  }

  if (isDismissed) return null

  return (
    <aside className="home-job-tip" aria-label="Gợi ý xem việc làm">
      <span className="material-symbols-outlined home-job-tip-icon" aria-hidden="true">tips_and_updates</span>
      <p><strong>Gợi ý:</strong> Di chuột vào tiêu đề việc làm để xem thêm thông tin chi tiết</p>
      <button type="button" className="home-job-tip-close" aria-label="Ẩn gợi ý xem việc làm" title="Ẩn gợi ý" onClick={dismiss}>
        <span className="material-symbols-outlined" aria-hidden="true">close</span>
      </button>
    </aside>
  )
}
