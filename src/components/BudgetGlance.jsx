import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useMoney } from '../hooks/useMoney'
import WeekBar from './WeekBar'

// Resumen de una mirada del dinero para la pantalla "Hoy".
export default function BudgetGlance() {
  const hidden = useStore((s) => s.settings.hideAmounts)
  const money = useMoney()

  if (money.mode === 'none') return null

  return (
    <section aria-labelledby="glance-title" className="glass rounded-3xl p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="glance-title" className="text-sm font-semibold uppercase tracking-wider text-text-muted">
          Esta semana
        </h2>
        <Link to="/dinero" className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm text-text-muted hover:text-text">
          Ver dinero <ChevronRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <WeekBar budget={money.current.bar} hidden={hidden} />
    </section>
  )
}
