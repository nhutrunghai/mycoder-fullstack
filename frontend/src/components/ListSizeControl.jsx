import { useEffect, useRef } from 'react'

export default function ListSizeControl({ value, onChange, sizes = [10, 15, 25], unit = 'dòng', more }) {
  const marker = useRef(null)
  const trigger = more?.load
  useEffect(() => {
    if (!trigger || !marker.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) trigger()
    }, { rootMargin: '100px' })
    observer.observe(marker.current)
    return () => observer.disconnect()
  }, [trigger])
  return <div className="flex flex-wrap items-center justify-end gap-2 px-2 py-1 text-xs">
    {value === 'all' && more && <span ref={marker} role="status">
      {more.busy ? 'Đang tải thêm…' : more.error ? <button type="button" onClick={more.retry}>Không tải được. Thử lại</button>
        : trigger ? <button type="button" onClick={trigger}>Tải thêm</button> : null}
    </span>}
    <select aria-label={`Số ${unit} mỗi trang`} className="rounded-md border border-slate-200 px-2 py-1.5" value={value}
      onChange={e => onChange(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
      {sizes.map(size => <option key={size} value={size}>{size} {unit} / trang</option>)}
      <option value="all">Hiển thị tất cả</option>
    </select>
  </div>
}
