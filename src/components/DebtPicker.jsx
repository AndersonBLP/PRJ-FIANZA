import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import Money from './Money'

// "¿A cuál préstamo va este pago?" Al elegir uno, además de registrar el gasto, baja su saldo.
export default function DebtPicker({ choice, hidden, onPick, onSkip, onClose }) {
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (choice && !dialog.open) dialog.showModal()
    if (!choice && dialog.open) dialog.close()
  }, [choice])

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-labelledby="debt-picker-title"
      className="m-auto mb-0 w-full max-w-[560px] rounded-t-3xl border border-white/10 bg-surface p-0 text-text backdrop:bg-black/60 sm:mb-auto sm:rounded-3xl"
    >
      {choice && (
        <div className="space-y-3 p-5 pb-8">
          <div className="flex items-center justify-between">
            <h2 id="debt-picker-title" className="text-lg font-semibold">¿A cuál va este pago?</h2>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <p className="text-sm text-text-muted">Así también baja lo que te falta por pagar.</p>
          <ul className="space-y-2">
            {choice.options.map((debt) => (
              <li key={debt.id}>
                <button
                  type="button"
                  onClick={() => onPick(debt)}
                  className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-white/5 px-4 text-left hover:bg-white/10"
                >
                  <span className="text-lg" aria-hidden="true">{choice.category.icon}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-text">{debt.name}</span>
                    <span className="block text-xs text-text-muted">
                      Falta <Money value={Number(debt.balance)} hidden={hidden} />
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" onClick={onSkip} className="min-h-11 w-full rounded-xl text-sm text-text-muted hover:text-text">
            Registrar sin asociarlo a ninguno
          </button>
        </div>
      )}
    </dialog>
  )
}
