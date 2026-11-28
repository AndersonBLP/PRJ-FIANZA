import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { useSaved } from '../store/useSaved'
import { useToast } from '../hooks/useToast'
import { filterSaved, formatBytes, itemKind } from '../lib/saved'
import { storageUsage } from '../lib/media'
import SavedComposer from '../components/SavedComposer'
import SavedCard from '../components/SavedCard'
import ImageViewer from '../components/ImageViewer'
import Segmented from '../components/Segmented'
import Toast from '../components/Toast'

const KINDS = [
  { value: 'all', label: 'Todo' },
  { value: 'text', label: 'Notas' },
  { value: 'image', label: 'Fotos' },
  { value: 'audio', label: 'Voz' },
]

export default function SavedPage() {
  const items = useSaved((s) => s.items)
  const addItem = useSaved((s) => s.addItem)
  const updateText = useSaved((s) => s.updateText)
  const togglePin = useSaved((s) => s.togglePin)
  const removeItem = useSaved((s) => s.removeItem)
  const restoreItem = useSaved((s) => s.restoreItem)
  const { toast, show, dismiss } = useToast()
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [viewing, setViewing] = useState(null)
  const [usage, setUsage] = useState(null)

  const live = items.filter((i) => !i.deleted_at)
  const results = filterSaved(items, { query, kind })
  const kindsPresent = new Set(live.map(itemKind))

  useEffect(() => {
    storageUsage().then(setUsage)
  }, [items])

  const handleSave = (data) => {
    addItem(data)
    show('Guardado para siempre')
  }

  const handleRemove = (id) => {
    removeItem(id)
    show('Eliminado', { label: 'Deshacer', onClick: () => restoreItem(id) })
  }

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
      show('Copiado')
    } catch {
      show('No se pudo copiar')
    }
  }

  return (
    <main className="flex-1 space-y-4 overflow-y-auto px-4 pb-10 pt-4">
      <header className="px-1">
        <h1 className="text-2xl font-semibold text-text">Guardado</h1>
        <p className="text-sm text-text-muted">Lo que quieres tener a mano, para siempre.</p>
      </header>

      <SavedComposer onSave={handleSave} onError={show} />

      {live.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-surface px-3 focus-within:border-warning/60">
            <Search size={18} className="shrink-0 text-text-muted" aria-hidden="true" />
            <label htmlFor="saved-search" className="sr-only">Buscar en Guardado</label>
            <input
              id="saved-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar…"
              autoComplete="off"
              className="min-h-11 w-full bg-transparent text-base text-text outline-none placeholder:text-text-muted/70 [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Borrar búsqueda" className="flex h-9 w-9 items-center justify-center rounded-full text-text-muted hover:text-text">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </div>
          {kindsPresent.size > 1 && <Segmented label="Mostrar" options={KINDS} value={kind} onChange={setKind} />}
        </div>
      )}

      {live.length === 0 ? (
        <p className="px-1 py-6 text-center text-text-muted">
          Aquí va lo que no es un pendiente: la talla de los zapatos, una receta, la foto de una factura o una nota de voz.
        </p>
      ) : results.length === 0 ? (
        <p className="px-1 py-6 text-center text-text-muted">No encontré nada{query ? ` con “${query}”` : ''}.</p>
      ) : (
        <div className="space-y-3">
          {results.map((item) => (
            <SavedCard
              key={item.id}
              item={item}
              onOpenImage={setViewing}
              onTogglePin={togglePin}
              onEdit={(id, text) => {
                updateText(id, text)
                show('Cambios guardados')
              }}
              onRemove={handleRemove}
              onCopy={handleCopy}
            />
          ))}
        </div>
      )}

      {usage !== null && live.length > 0 && (
        <p className="px-1 text-center text-xs text-text-muted">
          Todo se guarda en este dispositivo · {formatBytes(usage)} usados
        </p>
      )}

      <ImageViewer mediaId={viewing} onClose={() => setViewing(null)} />
      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
