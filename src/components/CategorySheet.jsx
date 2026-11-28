import { useEffect, useRef, useState } from 'react'
import { Star, X } from 'lucide-react'
import { useStore } from '../store/useStore'
import { MAX_PINNED, categoriesOfType } from '../lib/categories'

// Hoja con todas las categorías de gasto. Tocar el nombre guarda (si hay monto);
// la estrella fija o quita la categoría de las 8 favoritas.
export default function CategorySheet({ open, onClose, onSelect, canSave }) {
  const dialogRef = useRef(null)
  const pinned = useStore((s) => s.settings.pinnedCategories)
  const togglePinned = useStore((s) => s.togglePinned)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (open && !dialog.open) {
      setNotice('')
      dialog.showModal()
    }
    if (!open && dialog.open) dialog.close()
  }, [open])

  const handlePin = (category) => {
    const result = togglePinned(category.id)
    if (result === 'full') setNotice(`Ya tienes ${MAX_PINNED} favoritas. Quita una para fijar ${category.name}.`)
    else if (result === 'pinned') setNotice(`${category.name} quedó entre tus favoritas.`)
    else setNotice(`${category.name} ya no está entre tus favoritas.`)
  }

  const handleSelect = (category) => {
    if (!canSave) return
    onSelect(category)
    onClose()
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      aria-labelledby="sheet-title"
      className="m-auto mb-0 w-full max-w-[560px] rounded-t-3xl border border-white/10 bg-surface p-0 text-text backdrop:bg-black/60 sm:mb-auto sm:rounded-3xl"
    >
      <div className="max-h-[80dvh] overflow-y-auto p-5 pb-8">
        <div className="mb-1 flex items-center justify-between">
          <h2 id="sheet-title" className="text-lg font-semibold">Todas las categorías</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
        <p className="mb-4 text-sm text-text-muted">
          {canSave ? 'Toca una para guardar. ' : ''}La estrella fija hasta {MAX_PINNED} favoritas en Registrar ({pinned.length}/{MAX_PINNED}).
        </p>

        <ul className="grid grid-cols-2 gap-2">
          {categoriesOfType('expense').map((category) => {
            const isPinned = pinned.includes(category.id)
            return (
              <li key={category.id} className="flex items-center rounded-2xl bg-white/5">
                <button
                  type="button"
                  onClick={() => handleSelect(category)}
                  disabled={!canSave}
                  className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-2xl py-1.5 pl-3 pr-1 text-left text-sm hover:bg-white/5 disabled:cursor-default disabled:hover:bg-transparent"
                >
                  <span className="shrink-0 text-lg" aria-hidden="true">{category.icon}</span>
                  <span className="min-w-0 break-words leading-tight">{category.name}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePin(category)}
                  aria-pressed={isPinned}
                  aria-label={isPinned ? `Quitar ${category.name} de favoritas` : `Fijar ${category.name} en favoritas`}
                  className="flex h-12 w-10 shrink-0 items-center justify-center rounded-2xl text-text-muted hover:text-warning"
                >
                  <Star size={18} className={isPinned ? 'fill-warning text-warning' : ''} aria-hidden="true" />
                </button>
              </li>
            )
          })}
        </ul>

        <p role="status" aria-live="polite" className="mt-3 min-h-5 text-sm text-warning">
          {notice}
        </p>
      </div>
    </dialog>
  )
}
