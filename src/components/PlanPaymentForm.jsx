import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useNotes } from '../store/useNotes'
import { useStore } from '../store/useStore'
import { guessCategory } from '../lib/categories'
import { localDateStr } from '../lib/dates'

const INPUT = 'min-h-11 rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-text outline-none focus:border-warning/60'

// "Planear un pago": crea a la vez el recordatorio y la línea en el plan del ciclo.
export default function PlanPaymentForm({ defaultDate, min, max, onSaved }) {
  const addNote = useNotes((s) => s.addNote)
  const reminderHour = useStore((s) => s.settings.reminderHour)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => localDateStr(defaultDate))

  const submit = (event) => {
    event.preventDefault()
    const value = parseFloat(amount)
    if (!text.trim() || !(value > 0)) return
    const [y, m, d] = date.split('-').map(Number)
    const note = addNote({
      text: text.trim(),
      dueAt: new Date(y, m - 1, d, reminderHour, 0).toISOString(),
      hasTime: false,
      extra: { amount: value, category_id: guessCategory(text) ?? 'otros' },
    })
    setText('')
    setAmount('')
    setOpen(false)
    onSaved?.(note)
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setDate(localDateStr(defaultDate))
          setOpen(true)
        }}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-sm text-text-muted hover:border-white/30 hover:text-text"
      >
        <Plus size={16} aria-hidden="true" /> Planear un pago
      </button>
    )
  }

  return (
    <form onSubmit={submit} className="animate-fade-in space-y-2 rounded-2xl bg-white/5 p-3">
      <label htmlFor="plan-text" className="sr-only">Qué vas a pagar</label>
      <input id="plan-text" required autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="¿Qué vas a pagar? (ej. Pagar alquiler)" className={`${INPUT} w-full`} />
      <div className="flex gap-2">
        <label htmlFor="plan-amount" className="sr-only">Monto</label>
        <input id="plan-amount" required type="number" inputMode="decimal" step="any" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Monto (RD$)" className={`${INPUT} min-w-0 flex-1`} />
        <label htmlFor="plan-date" className="sr-only">Fecha</label>
        <input id="plan-date" required type="date" value={date} min={min ? localDateStr(min) : undefined} max={max ? localDateStr(max) : undefined} onChange={(e) => setDate(e.target.value || localDateStr(defaultDate))} className={`${INPUT} w-40`} />
      </div>
      <p className="text-xs text-text-muted">Te lo recuerdo ese día y queda reservado en el plan.</p>
      <div className="flex gap-2">
        <button type="submit" className="min-h-10 flex-1 rounded-xl bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90">Planear</button>
        <button type="button" onClick={() => setOpen(false)} className="min-h-10 rounded-xl px-3 text-sm text-text-muted hover:text-text">Cancelar</button>
      </div>
    </form>
  )
}
