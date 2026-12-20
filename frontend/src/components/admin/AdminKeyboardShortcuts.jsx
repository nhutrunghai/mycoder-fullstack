import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import './admin-table.css'

export default function AdminKeyboardShortcuts({ actions = [] }) {
  const [open, setOpen] = useState(false)
  const titleId = useId()
  const triggerRef = useRef(null)
  const panelRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (event) => {
      if (open) {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.stopImmediatePropagation()
          setOpen(false)
          triggerRef.current?.focus()
        }
        return
      }
      if (event.defaultPrevented || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || event.isComposing) return
      const action = actions.find((item) => item.key === event.key.toLowerCase())
      if (!action || action.disabled) return
      const dialog = document.querySelector('[role="dialog"][aria-modal="true"]')
      if (dialog && !action.inForm) return
      if (!dialog && action.inForm) return
      if (action.inForm && !document.activeElement?.closest('[role="dialog"]')) return
      if (!action.inForm && event.target.closest?.('input,textarea,select,[contenteditable="true"]') && event.target.type !== 'checkbox') return
      event.preventDefault()
      action.run()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [actions, open])

  useEffect(() => {
    if (!open) return
    panelRef.current?.querySelector('button')?.focus()
    const outside = (event) => {
      if (!panelRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) {
        setOpen(false)
        if (document.activeElement && panelRef.current?.contains(document.activeElement)) triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  return (
    <>
      <button ref={triggerRef} type="button" className="admin-shortcuts-trigger" title="Hướng dẫn phím tắt" aria-label="Hướng dẫn phím tắt" aria-expanded={open} aria-controls={open ? titleId : undefined} onClick={() => setOpen(!open)}>
        <span className="material-symbols-outlined" aria-hidden="true">keyboard</span>
      </button>
      {open && createPortal(
        <aside ref={panelRef} className="admin-shortcuts-toast" role="dialog" aria-labelledby={titleId}>
          <header><h2 id={titleId}>Phím tắt trang hiện tại</h2><button type="button" aria-label="Đóng hướng dẫn phím tắt" onClick={() => { setOpen(false); triggerRef.current?.focus() }}><span className="material-symbols-outlined" aria-hidden="true">close</span></button></header>
          <dl>{actions.map((action) => <div key={action.key}><dt>{action.label}</dt><dd><kbd>Alt</kbd><span>+</span><kbd>{action.key.toUpperCase()}</kbd></dd></div>)}<div><dt>Đóng bảng hướng dẫn / hộp thoại</dt><dd><kbd>Esc</kbd></dd></div></dl>
        </aside>, document.body
      )}
    </>
  )
}
