import { Link } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import PrivacyToggle from './PrivacyToggle'

// Encabezado de las pantallas dentro de "Dinero", con regreso.
export default function SubHeader({ title, description, back = '/dinero', backLabel = 'Dinero', privacy = true }) {
  return (
    <header className="space-y-1 px-1">
      <div className="flex items-center justify-between">
        <Link to={back} className="-ml-2 flex min-h-10 items-center gap-0.5 rounded-lg pr-2 text-sm text-text-muted hover:text-text">
          <ChevronLeft size={18} aria-hidden="true" /> {backLabel}
        </Link>
        {privacy && <PrivacyToggle />}
      </div>
      <h1 className="text-2xl font-semibold text-text">{title}</h1>
      {description && <p className="text-sm text-text-muted">{description}</p>}
    </header>
  )
}
