import LocationSelect from './LocationSelect.jsx'

const DIMENSIONS = {
  location: 'Địa điểm',
  salary: 'Mức lương',
  experience: 'Kinh nghiệm',
  category: 'Ngành nghề',
}

const SALARIES = [
  ['under-15', 'Dưới 15 triệu'],
  ['15-to-25', '15 đến dưới 25 triệu'],
  ['25-plus', 'Từ 25 triệu'],
  ['negotiable', 'Thỏa thuận'],
]

const LEVELS = [
  ['intern', 'Intern'], ['fresher', 'Fresher'], ['junior', 'Junior'],
  ['middle', 'Middle'], ['senior', 'Senior'], ['lead', 'Lead'],
]

export default function HomeJobFilters({ dimension, value, locations, categories, onDimensionChange, onValueChange }) {
  const dimensionOptions = Object.entries(DIMENSIONS).map(([optionValue, label]) => ({ value: optionValue, label }))
  const options = {
    location: locations.filter(({ value }) => value).map(({ value, label }) => [value, label]),
    salary: SALARIES,
    experience: LEVELS,
    category: categories.map(({ id, label }) => [id, label]),
  }[dimension]

  return (
    <div className="home-job-filters">
      <div className="home-filter-select">
        <span className="material-symbols-outlined" aria-hidden="true">tune</span>
        <LocationSelect
          options={dimensionOptions}
          value={dimension}
          onChange={onDimensionChange}
          label="Lọc theo"
          idPrefix="home-job-filter"
        />
      </div>
      <div className="home-filter-options" role="group" aria-label={DIMENSIONS[dimension]}>
        {[['', 'Tất cả'], ...options].map(([key, label]) => (
          <button
            key={key}
            type="button"
            title={dimension === 'salary' && key && key !== 'negotiable' ? `${label} VNĐ, theo mức lương tối đa công bố` : undefined}
            aria-pressed={value === key}
            onClick={() => onValueChange(key)}
          >{label}</button>
        ))}
      </div>
    </div>
  )
}
