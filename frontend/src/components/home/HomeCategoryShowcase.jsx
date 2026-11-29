import { Link } from 'react-router-dom'
import androidIcon from '../../assets/home-categories/android.svg'
import dockerIcon from '../../assets/home-categories/docker.svg'
import figmaIcon from '../../assets/home-categories/figma.svg'
import javascriptIcon from '../../assets/home-categories/javascript.svg'
import nodeIcon from '../../assets/home-categories/nodejs.svg'
import pythonIcon from '../../assets/home-categories/python.svg'
import reactIcon from '../../assets/home-categories/react.svg'
import seleniumIcon from '../../assets/home-categories/selenium.svg'

const CATEGORY_VISUALS = {
  'backend-development': { title: 'Backend Development', image: nodeIcon, tone: 'green', topics: ['Node.js', 'Java', 'API'] },
  'frontend-development': { title: 'Frontend Development', image: reactIcon, tone: 'blue', topics: ['React', 'Vue.js', 'TypeScript'] },
  'fullstack-development': { title: 'Fullstack Development', image: javascriptIcon, tone: 'yellow', topics: ['JavaScript', 'Web', 'API'] },
  'mobile-development': { title: 'Phát triển ứng dụng di động', image: androidIcon, tone: 'green', topics: ['Android', 'iOS', 'Flutter'] },
  'devops-cloud': { title: 'DevOps / Cloud', image: dockerIcon, tone: 'blue', topics: ['Docker', 'AWS', 'Kubernetes'] },
  'data-ai-machine-learning': { title: 'Data / AI', image: pythonIcon, tone: 'yellow', topics: ['Python', 'Data', 'AI'] },
  'qa-testing': { title: 'QA / Testing', image: seleniumIcon, tone: 'green', topics: ['Manual', 'Automation', 'Testing'] },
  'ui-ux-design': { title: 'UI/UX Design', image: figmaIcon, tone: 'rose', topics: ['UI', 'UX', 'Figma'] },
}

function categoryUrl(category) {
  const params = new URLSearchParams({
    category_id: category.id,
    category_name: CATEGORY_VISUALS[category.slug]?.title || category.name,
  })
  return `/search-jobs?${params}`
}

export default function HomeCategoryShowcase({ categories }) {
  const visibleCategories = categories.filter(({ slug }) => CATEGORY_VISUALS[slug])
  if (!visibleCategories.length) return null

  return (
    <section className="home-category-showcase" aria-labelledby="home-category-showcase-title">
      <div className="home-container">
        <header className="home-category-heading">
          <div>
            <h2 id="home-category-showcase-title">Khám phá ngành nghề IT</h2>
            <p>Chọn lĩnh vực phù hợp và tìm cơ hội tiếp theo của bạn.</p>
          </div>
          <Link to="/search-jobs" className="home-category-all">
            Tất cả việc làm
            <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span>
          </Link>
        </header>
        <ul className="home-category-grid">
          {visibleCategories.map((category) => {
            const visual = CATEGORY_VISUALS[category.slug]
            const topics = category.children?.length
              ? category.children.slice(0, 3).map((child) => child.name)
              : visual.topics

            return (
              <li key={category.id}>
                <Link className="home-category-card" to={categoryUrl(category)}>
                  <span className={`home-category-image is-${visual.tone}`} aria-hidden="true">
                    <img src={visual.image} alt="" width="42" height="42" loading="lazy" decoding="async" />
                  </span>
                  <span className="home-category-title">{visual.title}</span>
                  <span className="home-category-topics">
                    {topics.map((topic) => <span key={topic}>{topic}</span>)}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
