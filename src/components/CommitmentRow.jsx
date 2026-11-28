import { Check } from 'lucide-react'
import { commitmentIcon } from '../lib/plan'
import Money from './Money'
import PlatformIcon from './PlatformIcon'

const dateLabel = (date) => date.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' })

const KIND_LABEL = { subscription: 'Suscripción', fixed: 'Pago fijo', debt: 'Cuota', planned: 'Planeado' }

// Una línea del plan: suscripción, pago fijo, cuota o pago planeado.
export default function CommitmentRow({ item, hidden }) {
  const emoji = commitmentIcon(item)
  return (
    <li className="flex items-center gap-3 py-2">
      {item.kind === 'subscription' ? (
        <PlatformIcon subscription={item.source} size={32} />
      ) : (
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-base" aria-hidden="true">
          {emoji}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className={`truncate text-sm ${item.paid ? 'text-text-muted' : 'text-text'}`}>{item.name}</p>
        <p className="text-xs text-text-muted">
          {KIND_LABEL[item.kind]} · {dateLabel(item.date)}
          {item.paid && (
            <span className="ml-1 inline-flex items-center gap-0.5 text-success">
              · <Check size={12} aria-hidden="true" /> {item.paidEarly ? 'pagado antes, no cuenta aquí' : 'pagado'}
            </span>
          )}
        </p>
      </div>
      <span className={`shrink-0 text-sm ${item.paid ? 'text-text-muted' : 'text-text'}`}>
        {item.estimated && !hidden && <span className="mr-1 text-xs text-text-muted">aprox.</span>}
        {item.amount > 0 || hidden ? <Money value={item.amount} hidden={hidden} /> : <span className="text-xs text-text-muted">monto por ver</span>}
      </span>
    </li>
  )
}
