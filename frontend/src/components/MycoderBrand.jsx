export default function MycoderBrand({ role, tone = 'light', className = '' }) {
  return (
    <span className={`mycoder-brand mycoder-brand--${tone} ${className}`.trim()}>
      <span className="mycoder-brand__mark" aria-hidden="true">
        <span className="material-symbols-outlined">code</span>
      </span>
      <span className="mycoder-brand__name">MYCODER</span>
      {role ? <span className="mycoder-brand__role">{role}</span> : null}
    </span>
  )
}
