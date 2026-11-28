import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useToast } from '../hooks/useToast'
import { categoryById, guessCategory } from '../lib/categories'
import { fixedEstimate } from '../lib/plan'
import SubHeader from '../components/SubHeader'
import Money from '../components/Money'
import Toast from '../components/Toast'

const INPUT = 'min-h-11 rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60'
const PRESETS = [
  { name: 'Luz', icon: '💡', category_id: '3' },
  { name: 'Agua', icon: '💧', category_id: '3' },
  { name: 'Internet', icon: '🌐', category_id: '3' },
  { name: 'Casa', icon: '🏠', category_id: 'casa' },
  { name: 'Teléfono', icon: '📱', category_id: 'telefono' },
  { name: '', icon: '✏️', category_id: null, label: 'Otro' },
]

function FixedForm({ preset, onCancel, onSave }) {
  const [name, setName] = useState(preset.name)
  const [day, setDay] = useState(5)
  const [estimate, setEstimate] = useState('')

  const submit = (event) => {
    event.preventDefault()
    if (!name.trim()) return
    onSave({
      name: name.trim(),
      day_of_month: Number(day),
      estimate: parseFloat(estimate) > 0 ? Math.round(parseFloat(estimate) * 100) / 100 : null,
      category_id: preset.category_id ?? guessCategory(name) ?? 'otros',
    })
  }

  return (
    <form onSubmit={submit} aria-label="Nuevo pago fijo" className="glass animate-fade-in space-y-3 rounded-3xl p-5">
      <div>
        <label htmlFor="fixed-name" className="mb-1.5 block text-sm text-text-muted">¿Qué pagas?</label>
        <input id="fixed-name" required autoFocus={!preset.name} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Colegio" className={`${INPUT} w-full`} />
      </div>
      <div className="flex gap-2">
        <div className="w-32">
          <label htmlFor="fixed-day" className="mb-1.5 block text-sm text-text-muted">Día de pago</label>
          <select id="fixed-day" value={day} onChange={(e) => setDay(e.target.value)} className={`${INPUT} w-full`}>
            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
          </select>
        </div>
        <div className="min-w-0 flex-1">
          <label htmlFor="fixed-estimate" className="mb-1.5 block text-sm text-text-muted">Más o menos (opcional)</label>
          <div className={`${INPUT} flex items-center focus-within:border-warning/60`}>
            <span className="mr-1 text-sm text-text-muted" aria-hidden="true">RD$</span>
            <input id="fixed-estimate" type="number" inputMode="decimal" step="any" min="0" autoFocus={Boolean(preset.name)} value={estimate} onChange={(e) => setEstimate(e.target.value)} className="w-full bg-transparent outline-none" />
          </div>
        </div>
      </div>
      <p className="text-xs text-text-muted">Te lo recuerdo una semana antes. Cuando lo pagues, te pregunto el monto; la próxima vez uso ese.</p>
      <div className="flex gap-2">
        <button type="submit" className="min-h-11 flex-1 rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90">Guardar pago fijo</button>
        <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 text-text-muted hover:text-text">Cancelar</button>
      </div>
    </form>
  )
}

export default function FixedPaymentsPage() {
  const fixedPayments = useStore((s) => s.fixedPayments)
  const transactions = useStore((s) => s.transactions)
  const hidden = useStore((s) => s.settings.hideAmounts)
  const addFixedPayment = useStore((s) => s.addFixedPayment)
  const removeFixedPayment = useStore((s) => s.removeFixedPayment)
  const restoreFixedPayment = useStore((s) => s.restoreFixedPayment)
  const { toast, show, dismiss } = useToast()
  const [preset, setPreset] = useState(null)

  const existing = new Set(fixedPayments.map((f) => f.name.toLowerCase()))

  const save = (data) => {
    addFixedPayment(data)
    setPreset(null)
    show(`${data.name} añadido. Te lo recuerdo cada mes el día ${data.day_of_month}.`)
  }

  const remove = (fixed) => {
    const removed = removeFixedPayment(fixed.id)
    show(`${fixed.name} eliminado`, { label: 'Deshacer', onClick: () => restoreFixedPayment(removed) })
  }

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <SubHeader title="Pagos fijos" description="Pagos de cada mes cuyo monto cambia: luz, agua, internet, casa…" />

      {fixedPayments.length > 0 && (
        <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
          {[...fixedPayments].sort((a, b) => a.day_of_month - b.day_of_month).map((fixed) => {
            const estimate = fixedEstimate(fixed, transactions)
            return (
              <li key={fixed.id} className="flex items-center gap-3 py-2.5">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.07] text-lg" aria-hidden="true">
                  {PRESETS.find((p) => p.name === fixed.name)?.icon ?? categoryById(fixed.category_id)?.icon ?? '📅'}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm text-text">{fixed.name}</p>
                  <p className="text-xs text-text-muted">Día {fixed.day_of_month} de cada mes</p>
                </div>
                {estimate > 0 ? (
                  <span className="text-sm text-text">
                    {!hidden && <span className="mr-1 text-xs text-text-muted">aprox.</span>}
                    <Money value={estimate} hidden={hidden} />
                  </span>
                ) : (
                  <span className="text-xs text-text-muted">monto por ver</span>
                )}
                <button type="button" onClick={() => remove(fixed)} aria-label={`Eliminar ${fixed.name}`} className="flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text">
                  <Trash2 size={16} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>
      )}

      {preset ? (
        <FixedForm key={preset.label ?? preset.name} preset={preset} onSave={save} onCancel={() => setPreset(null)} />
      ) : (
        <section aria-labelledby="fixed-add-title" className="space-y-2">
          <h2 id="fixed-add-title" className="flex items-center gap-1 px-1 text-sm font-semibold uppercase tracking-wider text-text-muted">
            <Plus size={14} aria-hidden="true" /> Añadir
          </h2>
          <div className="flex flex-wrap gap-2">
            {PRESETS.filter((p) => !p.name || !existing.has(p.name.toLowerCase())).map((p) => (
              <button
                key={p.label ?? p.name}
                type="button"
                onClick={() => setPreset(p)}
                className="flex min-h-10 items-center gap-1.5 rounded-full bg-white/5 px-3 text-sm text-text hover:bg-white/10"
              >
                <span aria-hidden="true">{p.icon}</span> {p.label ?? p.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
