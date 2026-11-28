import { useState } from 'react'
import { Check, Pencil } from 'lucide-react'
import { useStore } from '../store/useStore'
import Money from './Money'

const dateLabel = (date) => date.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' })
const STATUS = { received: 'llegó', pending: 'por confirmar', expected: 'esperado' }

// Un cobro esperado. "Cambiar este cobro" ajusta solo esa fecha, sin tocar el monto de siempre.
export default function IncomeLineRow({ line, hidden }) {
  const setIncomeOverride = useStore((s) => s.setIncomeOverride)
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState('')
  const canEdit = line.status !== 'received'
  const usual = line.income.schedule.find((e) => Number(e.day) === line.date.getDate())?.amount

  const save = (event) => {
    event.preventDefault()
    const amount = parseFloat(value)
    if (!(amount > 0)) return
    setIncomeOverride(line.income.id, line.key, amount)
    setEditing(false)
  }

  return (
    <li className="py-2">
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-success/15 text-base" aria-hidden="true">💼</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-text">{line.income.name}</p>
          <p className="text-xs text-text-muted">
            {dateLabel(line.date)} · {line.status === 'received' ? (
              <span className="inline-flex items-center gap-0.5 text-success"><Check size={12} aria-hidden="true" /> {STATUS.received}</span>
            ) : STATUS[line.status]}
            {line.overridden && ' · monto cambiado'}
          </p>
        </div>
        <Money value={line.amount} hidden={hidden} className="shrink-0 text-sm text-text" />
        {canEdit && (
          <button
            type="button"
            onClick={() => {
              setValue(String(line.amount))
              setEditing((v) => !v)
            }}
            aria-expanded={editing}
            aria-label={`Cambiar solo el cobro del ${dateLabel(line.date)}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text"
          >
            <Pencil size={16} aria-hidden="true" />
          </button>
        )}
      </div>

      {editing && (
        <form onSubmit={save} className="animate-fade-in mt-2 flex flex-wrap items-center gap-2 pl-11">
          <label htmlFor={`override-${line.key}`} className="sr-only">Monto de este cobro</label>
          <input
            id={`override-${line.key}`}
            type="number"
            inputMode="decimal"
            step="any"
            min="0"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-10 w-36 rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-text outline-none focus:border-warning/60"
          />
          <button type="submit" className="min-h-10 rounded-xl bg-primary px-3 text-sm font-medium text-white">Guardar</button>
          {line.overridden && (
            <button
              type="button"
              onClick={() => {
                setIncomeOverride(line.income.id, line.key, null)
                setEditing(false)
              }}
              className="min-h-10 rounded-xl px-2 text-sm text-text-muted hover:text-text"
            >
              Volver a {Number(usual).toLocaleString('es-DO')}
            </button>
          )}
          <p className="w-full text-xs text-text-muted">Solo cambia este cobro. Los demás siguen con el monto de siempre.</p>
        </form>
      )}
    </li>
  )
}
