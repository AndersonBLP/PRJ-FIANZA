import { useId } from 'react'
import Segmented from './Segmented'

const CYCLE_OPTIONS = [
  { value: 'biweekly', label: 'Quincenal' },
  { value: 'monthly', label: 'Mensual' },
]

// "¿Cada cuánto cobras?" + día de cobro cuando es mensual.
export default function CycleFields({ type, payday, onTypeChange, onPaydayChange }) {
  const paydayId = useId()
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-sm text-text-muted">¿Cada cuánto cobras?</p>
        <Segmented label="Ciclo del presupuesto" options={CYCLE_OPTIONS} value={type} onChange={onTypeChange} />
      </div>
      {type === 'biweekly' ? (
        <p className="text-sm text-text-muted">Del 1 al 15 y del 16 a fin de mes.</p>
      ) : (
        <div>
          <label htmlFor={paydayId} className="mb-1.5 block text-sm text-text-muted">
            Día de cobro
          </label>
          <select
            id={paydayId}
            value={payday}
            onChange={(e) => onPaydayChange(Number(e.target.value))}
            className="min-h-11 w-full rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60"
          >
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
              <option key={day} value={day}>
                El {day} de cada mes
              </option>
            ))}
          </select>
          {payday > 28 && (
            <p className="mt-1.5 text-sm text-text-muted">Si el mes es más corto, cuenta desde su último día.</p>
          )}
        </div>
      )}
    </div>
  )
}
