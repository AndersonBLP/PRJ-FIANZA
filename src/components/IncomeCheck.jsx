import { useState } from 'react'
import { Wallet } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useMoney } from '../hooks/useMoney'
import { pendingIncomeChecks } from '../lib/incomes'
import { localDateStr } from '../lib/dates'

const BUTTON = 'min-h-10 rounded-xl px-3 text-sm font-medium transition-colors'
const formatAmount = (value) => `RD$ ${Number(value).toLocaleString('es-DO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// "Hoy cobras tu Sueldo. ¿Ya te llegó RD$ 23,456.78?" con un toque para confirmar.
// Si llegó distinto, se escribe el monto real solo para ese cobro.
export default function IncomeCheck({ onDone }) {
  const money = useMoney()
  const incomes = useStore((s) => s.incomes)
  const transactions = useStore((s) => s.transactions)
  const confirmIncome = useStore((s) => s.confirmIncome)
  const snoozeIncome = useStore((s) => s.snoozeIncome)
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const [editing, setEditing] = useState(false)
  const [amount, setAmount] = useState('')

  const pending = pendingIncomeChecks(incomes, transactions, new Date(), money.current.cycle)
  if (pending.length === 0) return null
  const occurrence = pending[0]
  const isToday = occurrence.key === localDateStr()
  const day = occurrence.date.toLocaleDateString('es-DO', { day: 'numeric', month: 'long' })

  const confirm = (value) => {
    const tx = confirmIncome(occurrence.income.id, occurrence.key, value)
    setEditing(false)
    setAmount('')
    onDone?.(`Listo, tu ${occurrence.income.name.toLowerCase()} quedó registrado`, { label: 'Deshacer', onClick: () => deleteTransaction(tx.id) })
  }

  const submitOther = (event) => {
    event.preventDefault()
    const value = parseFloat(amount)
    if (value > 0) confirm(value)
  }

  return (
    <section aria-labelledby="income-check-title" className="animate-fade-in rounded-2xl border border-success/30 bg-success/10 p-4">
      <div className="flex items-start gap-3">
        <Wallet size={20} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
        <h2 id="income-check-title" className="text-sm leading-snug text-text">
          {isToday ? `Hoy cobras tu ${occurrence.income.name.toLowerCase()}.` : `Tu ${occurrence.income.name.toLowerCase()} del ${day}:`}{' '}
          ¿Ya te llegó {formatAmount(occurrence.expected)}?
        </h2>
      </div>

      {editing ? (
        <form onSubmit={submitOther} className="mt-3 flex gap-2">
          <label htmlFor="income-other" className="sr-only">Monto que llegó</label>
          <div className="flex min-h-10 flex-1 items-center rounded-xl border border-white/10 bg-black/20 px-3 focus-within:border-warning/60">
            <span className="mr-1 text-sm text-text-muted" aria-hidden="true">RD$</span>
            <input
              id="income-other"
              type="number"
              inputMode="decimal"
              step="any"
              min="0"
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Monto que llegó"
              className="w-full bg-transparent text-text outline-none"
            />
          </div>
          <button type="submit" disabled={!(parseFloat(amount) > 0)} className={`${BUTTON} bg-primary text-white disabled:opacity-50`}>
            Guardar
          </button>
          <button type="button" onClick={() => setEditing(false)} className={`${BUTTON} text-text-muted hover:text-text`}>
            Cancelar
          </button>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => confirm(occurrence.expected)} className={`${BUTTON} bg-success/20 text-success hover:bg-success/30`}>
            Sí, llegó
          </button>
          <button type="button" onClick={() => setEditing(true)} className={`${BUTTON} bg-white/10 text-text hover:bg-white/15`}>
            Fue otro monto
          </button>
          <button
            type="button"
            onClick={() => snoozeIncome(occurrence.income.id, occurrence.key)}
            className={`${BUTTON} text-text-muted hover:text-text`}
          >
            Aún no
          </button>
        </div>
      )}
    </section>
  )
}
