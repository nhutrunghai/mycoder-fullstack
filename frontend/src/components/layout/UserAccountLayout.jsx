import PublicHeader from './PublicHeader.jsx'
import PublicFooter from './PublicFooter.jsx'
import PublicJobSlogan from '../PublicJobSlogan.jsx'
import useCurrentUser from '../../hooks/useCurrentUser.js'

export default function UserAccountLayout({ activeAccountPath = '', children, className = '' }) {
  const session = useCurrentUser()

  return (
    <div className={`min-h-screen bg-[#f6f8fb] text-slate-900 ${className}`.trim()}>
      <PublicHeader
        session={session}
        activeAccountPath={activeAccountPath}
        containerClassName="max-w-[1180px] px-4 sm:px-5"
      />
      <PublicJobSlogan />
      {children}
      <PublicFooter />
    </div>
  )
}
