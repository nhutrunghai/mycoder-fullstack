import badge from '../../assets/job-promotion-badge.png'
import './job-promotion-badge.css'

export default function JobPromotionBadge({ isPromoted }) {
  if (!isPromoted) return null

  return (
    <img
      className="home-promotion-badge"
      src={badge}
      width="76"
      height="88"
      alt="Tin đang được quảng bá"
      title="Tin đang được quảng bá"
      decoding="async"
    />
  )
}
