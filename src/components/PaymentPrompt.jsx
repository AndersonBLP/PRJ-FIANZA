import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { HandCoins, X } from 'lucide-react'
import { usePaymentPrompt } from '../store/usePaymentPrompt'
import { useStore } from '../store/useStore'
import { useToast } from '../hooks/useToast'
import { categoriesOfType, categoryById } from '../lib/categories'
import Toast from './Toast'

// Al marcar como hecha una tarea de pago ("Pagar la luz") pregunta si se quiere
// anotar el monto. Si ya se pagó antes, el monto y la categoría vienen escritos.
export default function PaymentPrompt() {
  const prompt = usePaymentPrompt((s) => s.prompt)
  const dismiss = usePaymentPrompt((s) => s.dismiss)
  const addTransaction = useStore((s) => s.addTransaction)
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const payDebt = useStore((s) => s.payDebt)
  const { toast, show, dismiss: dismissToast } = useToast()

  const [amount, setAmount] = useState('')
  const [categoryId, setCategoryId] = useState('otros')
  const amountRef = useRef(null)

  // Cada vez que llega una tarea nueva se rellenan los campos con la sugerencia.
  const [current, setCurrent] = useState(null)
  if (prompt !== current) {
    setCurrent(prompt)
    if (prompt) {
      setAmount(prompt.amount ? String(prompt.amount) : '')
      setCategoryId(prompt.categoryId)
    }
  }

  useEffect(() => {
    if (prompt && !prompt.amount) amountRef.current?.focus()
  }, [prompt])

  // Al cambiar de pantalla se cierra todo: la pregunta cuenta como "No, gracias"
  // y el aviso no se queda tapando el teclado de Registrar.
  const { pathname } = useLocation()
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    if (prompt) dismiss()
    if (toast) dismissToast()
  }

  const submit = (event) => {
    event.preventDefault()
    const value = parseFloat(amount)
    if (!(value > 0)) return
    const extra = prompt.occurrence ? { occurrence: prompt.occurrence } : {}
    // Una cuota o abono baja también el saldo de la deuda (y "Deshacer" lo devuelve).
    const tx = prompt.debtId
      ? payDebt(prompt.debtId, value, undefined, extra)
      : addTransaction(value, 'expense', categoryId, prompt.note, null, prompt.fixedId ? { fixed_id: prompt.fixedId, ...extra } : {})
    dismiss()
    const message = prompt.debtId
      ? `Abono a ${prompt.note} registrado. El saldo ya bajó.`
      : `Pago de ${prompt.note} registrado en ${categoryById(categoryId)?.name ?? 'Otros'}`
    show(message, { label: 'Deshacer', onClick: () => deleteTransaction(tx.id) })
  }

  return (
    <>
      {prompt && (
        <section
          aria-labelledby="payment-title"
          className="animate-slide-up fixed inset-x-0 bottom-24 z-50 mx-auto w-[calc(100%-1.5rem)] max-w-[536px] rounded-2xl border border-white/10 bg-surface p-4 shadow-2xl"
        >
          <div className="flex items-start gap-3">
            <HandCoins size={20} className="mt-0.5 shrink-0 text-success" aria-hidden="true" />
            <h2 id="payment-title" className="flex-1 text-sm leading-snug text-text">
              Listo, un pendiente menos. ¿Anoto cuánto pagaste de {prompt.note}?
            </h2>
            <button
              type="button"
              onClick={dismiss}
              aria-label="No registrar el pago"
              className="-m-2 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-text"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={submit} className="mt-3 space-y-2">
            <div className="flex gap-2">
              <label htmlFor="payment-amount" className="sr-only">Monto pagado en pesos</label>
              <div className="flex min-h-11 flex-1 items-center rounded-xl border border-white/10 bg-black/20 px-3 focus-within:border-warning/60">
                <span className="mr-1 text-sm text-text-muted" aria-hidden="true">RD$</span>
                <input
                  id="payment-amount"
                  ref={amountRef}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Monto"
                  className="w-full bg-transparent text-text outline-none"
                />
              </div>
              {prompt.debtId ? (
                <span className="flex min-h-11 items-center rounded-xl bg-black/20 px-3 text-sm text-text-muted">
                  {categoryById(categoryId)?.icon} {categoryById(categoryId)?.name}
                </span>
              ) : (
                <>
                  <label htmlFor="payment-category" className="sr-only">Categoría</label>
                  <select
                    id="payment-category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="min-h-11 max-w-[45%] rounded-xl border border-white/10 bg-black/20 px-2 text-sm text-text"
                  >
                    {categoriesOfType('expense').map((c) => (
                      <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={!(parseFloat(amount) > 0)}
                className="min-h-10 flex-1 rounded-xl bg-primary px-3 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-50"
              >
                Registrar pago
              </button>
              <button type="button" onClick={dismiss} className="min-h-10 rounded-xl px-3 text-sm text-text-muted hover:text-text">
                No, gracias
              </button>
            </div>
          </form>
        </section>
      )}
      <Toast toast={toast} onDismiss={dismissToast} />
    </>
  )
}
