import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useToast } from '../hooks/useToast'
import { categoriesOfType } from '../lib/categories'
import { incomeOccurrences } from '../lib/incomes'
import { addDays, startOfDay } from '../lib/dates'
import { findReceipt } from '../lib/incomes'
import SubHeader from '../components/SubHeader'
import Money from '../components/Money'
import IncomeLineRow from '../components/IncomeLineRow'
import ManualBudgetForm from '../components/ManualBudgetForm'
import Toast from '../components/Toast'

const INPUT = 'min-h-11 rounded-xl border border-white/10 bg-black/30 px-3 text-text outline-none focus:border-warning/60'
const MAX_DATES = 4
const emptyForm = () => ({ id: null, name: 'Sueldo', category_id: '5', schedule: [{ day: 14, amount: '' }, { day: 28, amount: '' }] })

function IncomeForm({ initial, onCancel, onSave }) {
  const [form, setForm] = useState(initial)
  const setRow = (index, changes) =>
    setForm((f) => ({ ...f, schedule: f.schedule.map((row, i) => (i === index ? { ...row, ...changes } : row)) }))
  const valid = form.name.trim() && form.schedule.length > 0 && form.schedule.every((r) => parseFloat(r.amount) > 0)

  const submit = (event) => {
    event.preventDefault()
    if (!valid) return
    onSave({
      ...form,
      name: form.name.trim(),
      schedule: form.schedule.map((r) => ({ day: Number(r.day), amount: Math.round(parseFloat(r.amount) * 100) / 100 })),
    })
  }

  return (
    <form onSubmit={submit} aria-label={form.id ? 'Editar ingreso fijo' : 'Nuevo ingreso fijo'} className="glass animate-fade-in space-y-4 rounded-3xl p-5">
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="income-name" className="mb-1.5 block text-sm text-text-muted">Nombre</label>
          <input id="income-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={`${INPUT} w-full`} />
        </div>
        <div className="w-36">
          <label htmlFor="income-category" className="mb-1.5 block text-sm text-text-muted">Tipo</label>
          <select id="income-category" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} className={`${INPUT} w-full`}>
            {categoriesOfType('income').map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </div>
      </div>

      <fieldset className="m-0 space-y-2 border-0 p-0">
        <legend className="mb-1.5 text-sm text-text-muted">Fechas de cobro y monto neto exacto (lo que te llega después de impuestos, seguro y AFP)</legend>
        {form.schedule.map((row, index) => (
          <div key={index} className="flex items-center gap-2">
            <label htmlFor={`income-day-${index}`} className="sr-only">Día de cobro {index + 1}</label>
            <select id={`income-day-${index}`} value={row.day} onChange={(e) => setRow(index, { day: Number(e.target.value) })} className={`${INPUT} w-28`}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>Día {d}</option>)}
            </select>
            <label htmlFor={`income-amount-${index}`} className="sr-only">Monto del día {row.day}</label>
            <div className={`${INPUT} flex min-w-0 flex-1 items-center focus-within:border-warning/60`}>
              <span className="mr-1 text-sm text-text-muted" aria-hidden="true">RD$</span>
              <input
                id={`income-amount-${index}`}
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                required
                value={row.amount}
                onChange={(e) => setRow(index, { amount: e.target.value })}
                placeholder="23,456.78"
                className="w-full bg-transparent outline-none"
              />
            </div>
            {form.schedule.length > 1 && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, schedule: f.schedule.filter((_, i) => i !== index) }))}
                aria-label={`Quitar el día ${row.day}`}
                className="flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
          </div>
        ))}
        {form.schedule.length < MAX_DATES && (
          <button
            type="button"
            onClick={() => setForm((f) => ({ ...f, schedule: [...f.schedule, { day: 1, amount: '' }] }))}
            className="flex min-h-10 items-center gap-1 rounded-lg px-1 text-sm text-text-muted hover:text-text"
          >
            <Plus size={16} aria-hidden="true" /> Añadir otra fecha
          </button>
        )}
        <p className="text-xs text-text-muted">Si un día cae en fin de semana se queda igual: ese día te pregunto si ya te llegó.</p>
      </fieldset>

      <div className="flex gap-2">
        <button type="submit" disabled={!valid} className="min-h-11 flex-1 rounded-xl bg-primary px-4 font-medium text-white hover:bg-primary/90 disabled:opacity-50">
          Guardar ingreso
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="min-h-11 rounded-xl px-4 text-text-muted hover:text-text">Cancelar</button>
        )}
      </div>
    </form>
  )
}

export default function IncomesPage() {
  const [params] = useSearchParams()
  const incomes = useStore((s) => s.incomes).filter((i) => !i.deleted_at)
  const transactions = useStore((s) => s.transactions)
  const hidden = useStore((s) => s.settings.hideAmounts)
  const budget = useStore((s) => s.budget)
  const addIncome = useStore((s) => s.addIncome)
  const updateIncome = useStore((s) => s.updateIncome)
  const removeIncome = useStore((s) => s.removeIncome)
  const restoreIncome = useStore((s) => s.restoreIncome)
  const { toast, show, dismiss } = useToast()
  const [editing, setEditing] = useState(() => (params.get('nuevo') || incomes.length === 0 ? emptyForm() : null))

  const save = (form) => {
    if (form.id) {
      updateIncome(form.id, { name: form.name, category_id: form.category_id, schedule: form.schedule })
      show('Ingreso actualizado')
    } else {
      addIncome({ name: form.name, category_id: form.category_id, schedule: form.schedule })
      show(`Listo. Tu ciclo ahora va de cobro a cobro: días ${form.schedule.map((r) => r.day).sort((a, b) => a - b).join(' y ')}.`)
    }
    setEditing(null)
  }

  const remove = (income) => {
    removeIncome(income.id)
    show(`${income.name} eliminado`, { label: 'Deshacer', onClick: () => restoreIncome(income.id) })
  }

  // Próximos cobros (desde hoy) con opción de cambiar uno puntual.
  const today = startOfDay(new Date())
  const used = new Set()
  const upcoming = incomeOccurrences(incomes, today, addDays(today, 62))
    .slice(0, 4)
    .map((o) => {
      const receipt = findReceipt(o, transactions, used)
      if (receipt) used.add(receipt.id)
      return { ...o, amount: receipt?.amount ?? o.expected, receipt, status: receipt ? 'received' : o.date <= today ? 'pending' : 'expected' }
    })

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <SubHeader title="Ingresos fijos" description="Con tus fechas reales de cobro, la app sabe cuánto entra en cada ciclo." />

      {incomes.length > 0 && (
        <ul className="space-y-3">
          {incomes.map((income) => (
            <li key={income.id} className="glass rounded-3xl p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-medium text-text">💼 {income.name}</p>
                <div className="flex gap-1">
                  <button type="button" onClick={() => setEditing({ ...income, schedule: income.schedule.map((r) => ({ ...r, amount: String(r.amount) })) })} className="min-h-10 rounded-lg px-2 text-sm text-text-muted hover:text-text">Editar</button>
                  <button type="button" onClick={() => remove(income)} className="min-h-10 rounded-lg px-2 text-sm text-text-muted hover:text-text">Eliminar</button>
                </div>
              </div>
              <ul className="mt-1 space-y-1 text-sm">
                {[...income.schedule].sort((a, b) => a.day - b.day).map((row) => (
                  <li key={row.day} className="flex justify-between text-text-muted">
                    <span>Día {row.day}</span>
                    <Money value={row.amount} hidden={hidden} className="text-text" />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      {editing ? (
        <IncomeForm key={editing.id ?? 'new'} initial={editing} onSave={save} onCancel={incomes.length > 0 ? () => setEditing(null) : null} />
      ) : (
        <button
          type="button"
          onClick={() => setEditing(emptyForm())}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-sm text-text-muted hover:border-white/30 hover:text-text"
        >
          <Plus size={16} aria-hidden="true" /> Añadir otro ingreso fijo
        </button>
      )}

      {upcoming.length > 0 && (
        <section aria-labelledby="upcoming-income-title">
          <h2 id="upcoming-income-title" className="mb-1 px-1 text-sm font-semibold uppercase tracking-wider text-text-muted">Próximos cobros</h2>
          <ul className="glass divide-y divide-white/5 rounded-3xl px-4">
            {upcoming.map((line) => <IncomeLineRow key={`${line.income.id}-${line.key}`} line={line} hidden={hidden} />)}
          </ul>
          <p className="mt-1.5 px-1 text-xs text-text-muted">¿Sabes que un mes llega distinto? Toca el lápiz y cambia solo ese cobro.</p>
        </section>
      )}

      {incomes.length === 0 && (
        <details className="glass rounded-3xl p-5" open={budget > 0}>
          <summary className="min-h-8 cursor-pointer text-sm text-text-muted">
            {budget > 0 ? 'Mientras tanto usas un presupuesto manual' : 'Prefiero poner un monto por ciclo'}
          </summary>
          <div className="mt-4">
            <ManualBudgetForm onSaved={() => show('Presupuesto guardado')} />
          </div>
        </details>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
