import { useId, useRef } from 'react'
import LocationSelect from './home/LocationSelect.jsx'
import { jobSearchLocations } from './jobSearchOptions.js'
import './public-job-search.css'

export default function PublicJobSearch({
  keyword,
  onKeywordChange,
  onKeywordClear,
  categories,
  categoryId,
  onCategoryChange,
  location,
  onLocationChange,
  onSearch,
  isSearching = false,
}) {
  const id = useId()
  const inputRef = useRef(null)

  return (
    <form className="public-job-search" role="search" aria-label="Tìm việc làm" onSubmit={(event) => {
      event.preventDefault()
      onSearch(keyword)
    }}>
      <div className="public-job-search-fields">
        <div className="public-job-search-field">
          <span className="material-symbols-outlined" aria-hidden="true">format_list_bulleted</span>
          <LocationSelect
            options={categories}
            value={categoryId}
            onChange={onCategoryChange}
            label="Danh mục nghề"
            triggerText="Danh mục nghề"
            idPrefix={`${id}-category`}
            className="public-job-search-select"
            triggerClassName="public-job-search-trigger"
            labelClassName="sr-only"
          />
        </div>
        <div className="public-job-search-field public-job-search-keyword">
          <span className="material-symbols-outlined" aria-hidden="true">search</span>
          <input ref={inputRef} aria-label="Từ khóa tìm kiếm" type="search" value={keyword} onChange={(event) => onKeywordChange(event.target.value)} placeholder="Vị trí, kỹ năng hoặc tên công ty" />
          {keyword && (
            <button type="button" className="public-job-search-clear" aria-label="Xóa từ khóa" onClick={() => {
              onKeywordChange('')
              onKeywordClear?.()
              inputRef.current?.focus()
            }}>
              <span className="material-symbols-outlined" aria-hidden="true">close</span>
            </button>
          )}
        </div>
        <div className="public-job-search-field">
          <span className="material-symbols-outlined" aria-hidden="true">location_on</span>
          <LocationSelect
            options={jobSearchLocations}
            value={location}
            onChange={onLocationChange}
            label="Địa điểm"
            idPrefix={`${id}-location`}
            className="public-job-search-select public-job-search-select-end"
            triggerClassName="public-job-search-trigger"
            labelClassName="sr-only"
          />
        </div>
      </div>
      <button type="submit" className="public-job-search-submit" aria-busy={isSearching}>
        {isSearching ? 'Đang tìm…' : 'Tìm kiếm'}
      </button>
    </form>
  )
}
