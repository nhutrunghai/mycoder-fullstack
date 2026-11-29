import PublicJobSlogan from './PublicJobSlogan.jsx'

export default function PublicJobSearchBand({ children, className = '' }) {
  return (
    <>
      <PublicJobSlogan />
      <section className={`public-job-search-band ${className}`.trim()}>
        <div className="public-job-search-band-inner mx-auto max-w-[1180px] px-4 py-[18px] sm:px-5">
          {children}
        </div>
      </section>
    </>
  )
}
