import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronRight, Repeat } from 'lucide-react'
import Numpad from '../components/Numpad'
import CategorySelector from '../components/CategorySelector'
import CategorySheet from '../components/CategorySheet'
import DebtPicker from '../components/DebtPicker'
import Segmented from '../components/Segmented'
import { useStore } from '../store/useStore'
import { useToast } from '../hooks/useToast'
import { addDays, localDateStr, startOfDay } from '../lib/dates'
import { categoriesOfType, categoryById } from '../lib/categories'
import { frequentEntries } from '../lib/budget'
import { debtCategory } from '../lib/plan'

const MAX_LENGTH = 10
const TYPE_OPTIONS = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Ingreso' },
]
const DATE_OPTIONS = [
  { value: 'today', label: 'Hoy' },
  { value: 'yesterday', label: 'Ayer' },
  { value: 'custom', label: 'Otro día' },
]

// Evita montos con más de 2 decimales o demasiado largos.
function sanitize(next, previous) {
  if (next.length > MAX_LENGTH) return previous
  const [, decimals] = next.split('.')
  if (decimals !== undefined && decimals.length > 2) return previous
  return next
}

const formatAmount = (value) => Number(value).toLocaleString('es-DO', { maximumFractionDigits: 2 })

export default function CapturePage() {
  const [type, setType] = useState('expense')
  const [amount, setAmount] = useState('0')
  const [note, setNote] = useState('')
  const [dateMode, setDateMode] = useState('today')
  const [customDate, setCustomDate] = useState(() => localDateStr())
  const [showDates, setShowDates] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [debtChoice, setDebtChoice] = useState(null) // { category, options }
  const { toast, show, dismiss } = useToast(5000)

  const transactions = useStore((s) => s.transactions)
  const pinnedIds = useStore((s) => s.settings.pinnedCategories)
  const addTransaction = useStore((s) => s.addTransaction)
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const debts = useStore((s) => s.debts)
  const payDebt = useStore((s) => s.payDebt)
  const hidden = useStore((s) => s.settings.hideAmounts)

  const numericAmount = parseFloat(amount)
  const canSave = numericAmount > 0

  const categories = useMemo(
    () =>
      type === 'expense'
        ? pinnedIds.map(categoryById).filter((c) => c?.type === 'expense')
        : categoriesOfType('income'),
    [type, pinnedIds],
  )
  const repeats = useMemo(() => frequentEntries(transactions, type), [transactions, type])

  const dateStr =
    dateMode === 'today'
      ? localDateStr()
      : dateMode === 'yesterday'
        ? localDateStr(addDays(startOfDay(new Date()), -1))
        : customDate
  const dateLabel = DATE_OPTIONS.find((o) => o.value === dateMode).label

  const updateAmount = (next) => setAmount((previous) => sanitize(next, previous))

  // En computadora se puede escribir el monto con el teclado.
  useEffect(() => {
    const onKeyDown = (event) => {
      const target = event.target
      // Se ignora si se está escribiendo en un campo de texto. Las opciones Gasto/Ingreso
      // y Hoy/Ayer también son <input>, pero de tipo radio: con ellas sí se escribe el monto.
      const typing = ['SELECT', 'TEXTAREA'].includes(target.tagName) || (target.tagName === 'INPUT' && target.type !== 'radio')
      if (typing) return
      if (target.closest?.('dialog')) return
      if (event.ctrlKey || event.metaKey || event.altKey) return
      setAmount((current) => {
        if (/^\d$/.test(event.key)) return sanitize(current === '0' ? event.key : current + event.key, current)
        if ((event.key === '.' || event.key === ',') && !current.includes('.')) return sanitize(`${current}.`, current)
        if (event.key === 'Backspace') return current.length > 1 ? current.slice(0, -1) : '0'
        return current
      })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const register = (value, categoryId, text) => {
    const category = categoryById(categoryId)
    const tx = addTransaction(value, type, categoryId, text.trim(), dateStr)
    resetForm()
    const where = dateMode === 'today' ? '' : ` (${dateLabel.toLowerCase()})`
    show(`Registrado en ${category?.name ?? 'Otros'}${where}`, { label: 'Deshacer', onClick: () => deleteTransaction(tx.id) })
  }

  const resetForm = () => {
    setAmount('0')
    setNote('')
    setDateMode('today')
    setShowDates(false)
  }

  // Préstamos y Deuda: si hay deudas de ese tipo, se pregunta a cuál va el pago.
  const handleCategory = (category) => {
    if (!canSave) return
    if (category.id === 'prestamos' || category.id === 'debt_payment') {
      const options = debts.filter((d) => Number(d.balance) > 0 && debtCategory(d) === category.id)
      if (options.length > 0) {
        setDebtChoice({ category, options })
        return
      }
    }
    register(numericAmount, category.id, note)
  }

  const handleDebtPick = (debt) => {
    const tx = payDebt(debt.id, numericAmount, dateStr, note.trim() ? { note: note.trim() } : {})
    setDebtChoice(null)
    resetForm()
    show(`Abono a ${debt.name}. El saldo ya bajó.`, { label: 'Deshacer', onClick: () => deleteTransaction(tx.id) })
  }

  const handleRepeat = (entry) => register(entry.amount, entry.categoryId, entry.note)

  return (
    <main className="flex flex-1 flex-col overflow-y-auto px-4 pb-4 pt-3 short:pb-2 short:pt-2">
      <header className="flex items-center gap-2">
        <h1 className="sr-only">Registrar</h1>
        <Segmented label="Tipo de movimiento" options={TYPE_OPTIONS} value={type} onChange={setType} className="mx-auto w-64" />
      </header>

      {/* El monto ocupa el espacio libre del centro; el resto queda abajo, al alcance del pulgar. */}
      <div className="flex min-h-20 flex-1 flex-col items-center justify-center gap-2 short:min-h-14 short:gap-1">
        <p className="flex items-end justify-center gap-2 px-2">
          <span className="pb-1 text-2xl text-text-muted">RD$</span>
          <span className={`text-6xl font-semibold tracking-tight short:text-4xl ${canSave ? 'text-text' : 'text-text-muted/50'}`}>{amount}</span>
        </p>
        {/* La confirmación va aquí, en el espacio libre, para no tapar el teclado. */}
        <div role="status" aria-live="polite" className="flex min-h-9 items-center">
          {toast && (
            <p key={toast.id} className="animate-fade-in flex items-center gap-1 rounded-full bg-success/10 py-1 pl-3 pr-1 text-sm text-text">
              {toast.message}
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action.onClick()
                    dismiss()
                  }}
                  className="min-h-8 rounded-full px-2 font-semibold text-warning hover:bg-white/5"
                >
                  {toast.action.label}
                </button>
              )}
            </p>
          )}
        </div>
      </div>

      <div className="space-y-3 short:space-y-2">

        <div className="flex gap-2">
          <label htmlFor="capture-note" className="sr-only">
            Nota del movimiento (opcional)
          </label>
          <input
            id="capture-note"
            type="text"
            value={note}
            maxLength={60}
            onChange={(e) => setNote(e.target.value)}
            placeholder={type === 'expense' ? '¿En qué? (opcional)' : '¿De qué? (opcional)'}
            autoComplete="off"
            className="min-h-11 short:min-h-10 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-text outline-none placeholder:text-text-muted/70 focus:border-warning/60"
          />
          <button
            type="button"
            onClick={() => setShowDates((v) => !v)}
            aria-expanded={showDates}
            aria-label={`Fecha: ${dateMode === 'custom' ? customDate : dateLabel}. Cambiar`}
            className={`flex min-h-11 short:min-h-10 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm ${
              dateMode === 'today' ? 'border-white/10 text-text-muted' : 'border-warning/50 text-warning'
            }`}
          >
            <CalendarDays size={16} aria-hidden="true" />
            {dateMode === 'custom' ? customDate.slice(5).split('-').reverse().join('/') : dateLabel}
          </button>
        </div>

        {showDates && (
          <div className="animate-fade-in space-y-2">
            <Segmented label="Fecha del movimiento" options={DATE_OPTIONS} value={dateMode} onChange={setDateMode} />
            {dateMode === 'custom' && (
              <>
                <label htmlFor="capture-date" className="sr-only">Elegir fecha</label>
                <input
                  id="capture-date"
                  type="date"
                  value={customDate}
                  max={localDateStr(addDays(startOfDay(new Date()), 31))}
                  onChange={(e) => setCustomDate(e.target.value || localDateStr())}
                  className="min-h-11 w-full rounded-xl border border-white/10 bg-black/20 px-3 text-sm text-text"
                />
              </>
            )}
          </div>
        )}

        {repeats.length > 0 && (
          <section aria-labelledby="repeat-title">
            <h2 id="repeat-title" className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-text-muted">
              <Repeat size={14} aria-hidden="true" /> Repetir
            </h2>
            <ul className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
              {repeats.map((entry) => {
                const category = categoryById(entry.categoryId)
                const label = entry.note || category?.name || 'Movimiento'
                return (
                  <li key={entry.key} className="shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRepeat(entry)}
                      aria-label={`Registrar de nuevo ${label}, ${formatAmount(entry.amount)} pesos`}
                      className="flex min-h-10 short:min-h-9 items-center gap-1.5 rounded-full bg-white/5 px-3 text-sm text-text hover:bg-white/10 active:scale-95"
                    >
                      <span aria-hidden="true">{category?.icon ?? '💸'}</span>
                      <span className="max-w-32 truncate">{label}</span>
                      <span className="text-text-muted">{formatAmount(entry.amount)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section aria-labelledby="category-title">
          <div className="mb-1.5 flex items-center justify-between px-1">
            <h2 id="category-title" className="text-xs font-semibold uppercase tracking-wider text-text-muted">
              {canSave ? 'Toca una categoría para guardar' : 'Escribe el monto y elige categoría'}
            </h2>
            {type === 'expense' && (
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                className="flex min-h-9 items-center gap-0.5 rounded-lg px-1 text-sm text-text-muted hover:text-text"
              >
                Todas <ChevronRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          <CategorySelector categories={categories} onSelect={handleCategory} disabled={!canSave} />
        </section>

        <Numpad value={amount} onChange={updateAmount} />
      </div>

      <CategorySheet open={sheetOpen} onClose={() => setSheetOpen(false)} onSelect={handleCategory} canSave={canSave} />
      <DebtPicker
        choice={debtChoice}
        hidden={hidden}
        onPick={handleDebtPick}
        onSkip={() => {
          const { category } = debtChoice
          setDebtChoice(null)
          register(numericAmount, category.id, note)
        }}
        onClose={() => setDebtChoice(null)}
      />
    </main>
  )
}
