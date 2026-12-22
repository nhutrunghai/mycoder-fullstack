import ListSizeControl from './ListSizeControl.jsx'

export default function ListFooter({ value, sizes, unit, more, count, pagination, busy, onPageChange, onSizeChange }) {
  const { page = 1, total = 0, total_pages: pages } = pagination
  const all = value === 'all'
  return (
    <div className="admin-record-footer">
      <span>{all ? `Đã tải ${count} / ${total}` : `Trang ${page} / ${pages || 1} · Tổng ${total}`} {unit}</span>
      <div className="flex flex-wrap items-center gap-2">
        {!all && <>
          <button type="button" disabled={busy || page <= 1} onClick={() => onPageChange(page - 1)}>Trước</button>
          <button type="button" disabled={busy || page >= (pages || 1)} onClick={() => onPageChange(page + 1)}>Sau</button>
        </>}
        <ListSizeControl value={value} sizes={sizes} unit={unit} onChange={onSizeChange} more={more} />
      </div>
    </div>
  )
}
