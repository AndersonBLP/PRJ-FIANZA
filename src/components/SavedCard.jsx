import { useState } from 'react'
import { Copy, MoreHorizontal, Pencil, Pin, PinOff, Trash2 } from 'lucide-react'
import { useMediaUrl } from '../hooks/useMediaUrl'
import { formatDuration } from '../lib/saved'

const ACTION = 'flex min-h-10 items-center gap-1.5 rounded-xl bg-white/5 px-3 text-sm text-text transition-colors hover:bg-white/10'
const dateLabel = (iso) => {
  const date = new Date(iso)
  const opts = { day: 'numeric', month: 'short' }
  if (date.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric'
  return date.toLocaleDateString('es-DO', opts)
}

function ImageThumb({ attachment, single, onOpen }) {
  const { url, missing } = useMediaUrl(attachment.id)
  return (
    <button
      type="button"
      onClick={() => onOpen(attachment.id)}
      aria-label="Ver foto completa"
      className={`block w-full overflow-hidden rounded-2xl bg-white/5 ${single ? 'max-h-80' : 'aspect-square'}`}
      style={single && attachment.width ? { aspectRatio: `${attachment.width} / ${attachment.height}` } : undefined}
    >
      {url && <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />}
      {missing && <span className="flex h-full min-h-24 items-center justify-center text-xs text-text-muted">Foto no disponible</span>}
    </button>
  )
}

function AudioPlayer({ attachment }) {
  const { url, missing } = useMediaUrl(attachment.id)
  return (
    <div className="space-y-1">
      {url && <audio controls preload="metadata" src={url} className="h-10 w-full" aria-label="Nota de voz" />}
      {missing && <p className="text-xs text-text-muted">Audio no disponible</p>}
      <p className="text-xs text-text-muted">Nota de voz · {formatDuration(attachment.duration)}</p>
    </div>
  )
}

// Una nota guardada: texto (se puede editar), fotos y audios.
export default function SavedCard({ item, onOpenImage, onTogglePin, onEdit, onRemove, onCopy }) {
  const [expanded, setExpanded] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(item.text)
  const [showAll, setShowAll] = useState(false)
  const images = item.attachments.filter((a) => a.type === 'image')
  const audios = item.attachments.filter((a) => a.type === 'audio')
  const long = item.text.length > 280 || item.text.split('\n').length > 6

  const saveEdit = (event) => {
    event.preventDefault()
    onEdit(item.id, draft)
    setEditing(false)
  }

  return (
    <article className="glass space-y-3 rounded-3xl p-4" aria-label={item.text ? item.text.slice(0, 60) : 'Nota guardada'}>
      {editing ? (
        <form onSubmit={saveEdit} className="space-y-2">
          <label htmlFor={`edit-${item.id}`} className="sr-only">Texto de la nota</label>
          <textarea
            id={`edit-${item.id}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.min(10, Math.max(3, draft.split('\n').length + 1))}
            autoFocus
            className="w-full resize-none rounded-xl border border-white/10 bg-black/20 p-3 text-base text-text outline-none focus:border-warning/60"
          />
          <div className="flex gap-2">
            <button type="submit" className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-white">Guardar</button>
            <button type="button" onClick={() => { setDraft(item.text); setEditing(false) }} className="min-h-10 rounded-xl px-3 text-sm text-text-muted hover:text-text">Cancelar</button>
          </div>
        </form>
      ) : (
        item.text && (
          <div>
            <p className={`whitespace-pre-wrap break-words text-base leading-relaxed text-text ${long && !showAll ? 'line-clamp-6' : ''}`}>{item.text}</p>
            {long && (
              <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-1 min-h-8 text-sm text-text-muted hover:text-text">
                {showAll ? 'Ver menos' : 'Ver todo'}
              </button>
            )}
          </div>
        )
      )}

      {images.length > 0 && (
        <div className={images.length === 1 ? '' : 'grid grid-cols-2 gap-2'}>
          {images.map((a) => <ImageThumb key={a.id} attachment={a} single={images.length === 1} onOpen={onOpenImage} />)}
        </div>
      )}
      {audios.map((a) => <AudioPlayer key={a.id} attachment={a} />)}

      <div className="flex items-center justify-between">
        <p className="flex items-center gap-1 text-xs text-text-muted">
          {item.pinned && <Pin size={12} className="text-warning" aria-label="Fijada" />}
          {dateLabel(item.created_at)}
        </p>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label="Más opciones"
          className="-m-2 flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text"
        >
          <MoreHorizontal size={20} aria-hidden="true" />
        </button>
      </div>

      {expanded && (
        <div className="animate-fade-in flex flex-wrap gap-2">
          <button type="button" className={ACTION} onClick={() => { onTogglePin(item.id); setExpanded(false) }}>
            {item.pinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}
            {item.pinned ? 'Quitar de arriba' : 'Fijar arriba'}
          </button>
          <button type="button" className={ACTION} onClick={() => { setDraft(item.text); setEditing(true); setExpanded(false) }}>
            <Pencil size={15} aria-hidden="true" /> {item.text ? 'Editar' : 'Añadir texto'}
          </button>
          {item.text && (
            <button type="button" className={ACTION} onClick={() => { onCopy(item.text); setExpanded(false) }}>
              <Copy size={15} aria-hidden="true" /> Copiar
            </button>
          )}
          <button type="button" className={`${ACTION} text-text-muted`} onClick={() => onRemove(item.id)}>
            <Trash2 size={15} aria-hidden="true" /> Eliminar
          </button>
        </div>
      )}
    </article>
  )
}
