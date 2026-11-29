import { Link } from 'react-router-dom'
import { useFavoriteStore } from '../../stores/useFavoriteStore.js'
import './floating-quick-actions.css'

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>
}

export default function FloatingQuickActions({ isAuthenticated }) {
  const favoriteIds = useFavoriteStore((state) => state.favoriteIds)

  return (
    <nav className="home-quick-actions" aria-label="Tiện ích nhanh">
      <Link to="/favorites" className="home-quick-action home-quick-heart" aria-label={`Việc yêu thích (${favoriteIds.size})`} title="Việc yêu thích">
        <Icon>favorite</Icon>
        <span className="home-quick-count">{favoriteIds.size}</span>
      </Link>
      <Link to={isAuthenticated ? '/user/profile' : '/register'} className="home-quick-action" aria-label="Kết nối" title="Kết nối">
        <Icon>person_add</Icon>
      </Link>
      <div className="home-quick-contact">
        <a href={`mailto:support@mycoder.vn?subject=${encodeURIComponent('Góp ý cho MYCODER')}`} className="home-quick-action home-quick-labeled" aria-label="Góp ý qua email" title="Góp ý qua email">
          <Icon>chat</Icon><span>Góp ý</span>
        </a>
        <a href={`mailto:support@mycoder.vn?subject=${encodeURIComponent('Yêu cầu hỗ trợ MYCODER')}`} className="home-quick-action home-quick-labeled" aria-label="Hỗ trợ qua email" title="Hỗ trợ qua email">
          <Icon>support_agent</Icon><span>Hỗ trợ</span>
        </a>
      </div>
    </nav>
  )
}
