import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import './dashboard-function-search.css'

function normalize(value) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim()
}

export default function DashboardFunctionSearch({ items, placeholder = 'Tìm chức năng...', label = 'Tìm chức năng trong tài khoản' }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const inputRef = useRef(null)
  const listRef = useRef(null)
  const listId = useId()
  const [state, setState] = useState(null)
  const { query = '', open = false, selected = 0 } = state?.pathname === pathname ? state : {}
  const search = normalize(query)
  const matches = search ? items.filter((item) => {
    const haystack = normalize(`${item.label} ${item.description || ''} ${item.keywords || ''}`)
    return search.split(/\s+/).every((word) => haystack.includes(word))
  }) : items

  const update = (patch) => setState((prev) => ({
    ...(prev?.pathname === pathname ? prev : { pathname, query: '', open: false, selected: 0 }),
    ...patch,
  }))

  useEffect(() => {
    const onShortcut = (event) => {
      if (event.defaultPrevented || event.isComposing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      inputRef.current?.focus()
      setState((prev) => ({ pathname, query: prev?.pathname === pathname ? prev.query : '', selected: 0, open: true }))
    }
    document.addEventListener('keydown', onShortcut)
    return () => document.removeEventListener('keydown', onShortcut)
  }, [pathname])

  const goTo = (item) => {
    setState(null)
    navigate(item.to)
  }

  return (
    <div className="candidate-dashboard-search-wrap" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) update({ open: false })
    }}>
      <div className="candidate-dashboard-search" role="search">
        <span className="material-symbols-outlined" aria-hidden="true">search</span>
        <input
          ref={inputRef}
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[selected] ? `${listId}-${selected}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onFocus={() => update({ open: true, selected: 0 })}
          onClick={() => { if (!open) update({ open: true, selected: 0 }) }}
          onChange={(event) => update({ query: event.target.value, open: true, selected: 0 })}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            if (event.key === 'Escape' && open) {
              event.preventDefault()
              update({ open: false })
            } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && matches.length) {
              event.preventDefault()
              const step = event.key === 'ArrowDown' ? 1 : -1
              const next = open ? (selected + step + matches.length) % matches.length : step === 1 ? 0 : matches.length - 1
              update({ open: true, selected: next })
              listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
            } else if (event.key === 'Enter' && open && matches[selected]) {
              event.preventDefault()
              goTo(matches[selected])
            }
          }}
        />
      </div>
      {open && (
        <div className="candidate-dashboard-search-menu">
          <div id={listId} ref={listRef} role="listbox" aria-label="Chức năng">
            {matches.map((item, index) => (
              <button
                type="button"
                tabIndex={-1}
                onMouseDown={(event) => event.preventDefault()}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selected === index}
                className={selected === index ? 'is-selected' : ''}
                key={item.to}
                onMouseEnter={() => update({ selected: index })}
                onClick={() => goTo(item)}
              >
                <span className="material-symbols-outlined" aria-hidden="true">{item.icon}</span>
                <span><strong>{item.label}</strong>{item.description && <small>{item.description}</small>}</span>
              </button>
            ))}
          </div>
          {!matches.length && <p role="status">Không tìm thấy chức năng phù hợp.</p>}
        </div>
      )}
    </div>
  )
}
