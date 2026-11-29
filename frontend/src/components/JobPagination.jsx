import './job-pagination.css'

export default function JobPagination({
  page, totalPages, onPageChange, isBusy = false, live = 'polite', label = 'Phân trang việc làm',
}) {
  const previousDisabled = isBusy || page <= 1
  const nextDisabled = isBusy || page >= totalPages

  return (
    <nav className="job-pagination" aria-label={label}>
      <button type="button" aria-label="Trang trước" title="Trang trước" aria-disabled={previousDisabled}
        onClick={() => { if (!previousDisabled) void onPageChange(page - 1) }}>
        <span className="material-symbols-outlined" aria-hidden="true">chevron_left</span>
      </button>
      <p className="job-pagination-count" aria-live={live} aria-atomic="true">
        <strong aria-current="page">{page}</strong><span> / {totalPages} trang</span>
      </p>
      <button type="button" aria-label="Trang tiếp theo" title="Trang tiếp theo" aria-disabled={nextDisabled}
        onClick={() => { if (!nextDisabled) void onPageChange(page + 1) }}>
        <span className="material-symbols-outlined" aria-hidden="true">chevron_right</span>
      </button>
    </nav>
  )
}
