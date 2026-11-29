import { useEffect, useRef, useState } from 'react'

export default function LocationSelect({
  options,
  value,
  onChange,
  label = 'Địa điểm',
  idPrefix = 'home-location',
  className = '',
  triggerClassName = '',
  labelClassName = '',
  showLocationIcon = false,
  triggerText,
}) {
  const rootRef = useRef(null)
  const [isOpen, setIsOpen] = useState(false)
  const selectedIndex = Math.max(0, options.findIndex((option) => option.value === value))
  const [activeIndex, setActiveIndex] = useState(selectedIndex)
  const active = isOpen ? activeIndex : selectedIndex
  const labelId = `${idPrefix}-label`
  const optionsId = `${idPrefix}-options`

  useEffect(() => {
    if (!isOpen) return undefined
    const closeOutside = (event) => {
      if (!rootRef.current?.contains(event.target)) setIsOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [isOpen])

  useEffect(() => {
    if (isOpen) {
      const list = rootRef.current?.querySelector('[role="listbox"]')
      const option = list?.children[activeIndex]
      if (option && option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
      else if (option && option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
        list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
      }
    }
  }, [activeIndex, isOpen])

  const choose = (index) => {
    onChange(options[index].value)
    setIsOpen(false)
  }

  const handleKeyDown = (event) => {
    if (['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key)) {
      event.preventDefault()
      if (!isOpen) {
        setActiveIndex(selectedIndex)
        setIsOpen(true)
      } else if (event.key === 'Enter' || event.key === ' ') {
        choose(activeIndex)
      } else if (event.key === 'Home') {
        setActiveIndex(0)
      } else if (event.key === 'End') {
        setActiveIndex(options.length - 1)
      } else {
        setActiveIndex((index) => Math.max(0, Math.min(options.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))))
      }
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setIsOpen(false)
    } else if (event.key === 'Tab') {
      setIsOpen(false)
    } else if (event.key.length === 1) {
      const letter = event.key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
      const next = options.findIndex((option, index) => index > active && option.label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().startsWith(letter))
      if (next >= 0) {
        event.preventDefault()
        setActiveIndex(next)
        setIsOpen(true)
      }
    }
  }

  return (
    <div ref={rootRef} className={`home-location-select ${className}`.trim()} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false)
    }}>
      <span id={labelId} className={`home-field-label ${labelClassName}`.trim()}>{label}</span>
      <button
        id={idPrefix}
        className={`home-location-trigger ${triggerClassName}`.trim()}
        type="button"
        role="combobox"
        aria-labelledby={labelId}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        aria-controls={optionsId}
        aria-activedescendant={isOpen ? `${idPrefix}-option-${activeIndex}` : undefined}
        onClick={() => { setActiveIndex(selectedIndex); setIsOpen((open) => !open) }}
        onKeyDown={handleKeyDown}
      >
        <span>{triggerText ?? options[selectedIndex].label}</span>
        {showLocationIcon && <span className="material-symbols-outlined location-select-icon" aria-hidden="true">location_on</span>}
        <span className="material-symbols-outlined" aria-hidden="true">expand_more</span>
      </button>
      {isOpen && (
        <ul id={optionsId} className="home-location-options" role="listbox" aria-labelledby={labelId}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${idPrefix}-option-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              className={index === activeIndex ? 'is-active' : ''}
              onPointerDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => choose(index)}
            >
              {option.label}
              {index === selectedIndex && <span className="material-symbols-outlined" aria-hidden="true">check</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
