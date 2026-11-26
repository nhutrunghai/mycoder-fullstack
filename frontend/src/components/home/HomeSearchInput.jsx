import { useEffect, useState } from 'react'

const ROLES = ['Backend Developer', 'Frontend Developer', 'Data Engineer', 'DevOps Engineer', 'QA Engineer']

export default function HomeSearchInput({ inputRef, value, onChange, reducedMotion }) {
  const [placeholder, setPlaceholder] = useState('')

  useEffect(() => {
    if (value) return undefined

    let timer
    let role = 0
    let length = 0
    let deleting = false

    function tick() {
      const text = ROLES[role]
      length += deleting ? -1 : 1
      setPlaceholder(text.slice(0, length))

      if (length === 0) {
        role = (role + 1) % ROLES.length
        deleting = false
        timer = window.setTimeout(tick, 180)
      } else if (length === text.length) {
        deleting = true
        timer = window.setTimeout(tick, 950)
      } else {
        timer = window.setTimeout(tick, deleting ? 30 : 65)
      }
    }

    function resume() {
      window.clearTimeout(timer)
      role = 0
      length = 0
      deleting = false
      const canType = !reducedMotion && !document.hidden
      setPlaceholder(canType ? '' : ROLES[role])
      if (canType) timer = window.setTimeout(tick, 150)
    }

    resume()
    document.addEventListener('visibilitychange', resume)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [value, reducedMotion])

  return (
    <div className="home-search-input">
      <input
        ref={inputRef}
        id="home-job-search"
        type="search"
        placeholder={ROLES[0]}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {!value && (
        <span className="home-search-hint" aria-hidden="true">
          {placeholder}
        </span>
      )}
    </div>
  )
}
