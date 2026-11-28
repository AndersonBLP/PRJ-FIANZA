import { Check, Circle, MoreHorizontal } from 'lucide-react'
import { formatDueLabel, startOfDay } from '../lib/dates'
import Money from './Money'

const ACTION_CLASS =
  'min-h-10 rounded-xl bg-white/5 px-3 text-sm text-text transition-colors hover:bg-white/10'

export default function NoteRow({ note, now, hidden, expanded, onToggleExpand, onToggleDone, onSnooze, onRemove, onKeep }) {
  const overdue = !note.done && isPast(note, now)
  const label = formatDueLabel(note.due_at, note.has_time, now)

  return (
    <li className="rounded-2xl transition-colors hover:bg-white/[0.03]">
      <div className="flex items-start gap-1">
        <button
          type="button"
          onClick={() => onToggleDone(note.id)}
          aria-label={note.done ? `Marcar como pendiente: ${note.text}` : `Marcar como hecha: ${note.text}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:text-success"
        >
          {note.done ? (
            <Check size={22} className="text-success" aria-hidden="true" />
          ) : (
            <Circle size={22} aria-hidden="true" />
          )}
        </button>

        <div className="min-w-0 flex-1 py-2.5">
          <p className={`break-words text-base leading-snug ${note.done ? 'text-text-muted line-through' : 'text-text'}`}>
            {note.text}
          </p>
          {label && !note.done && (
            <p className={`mt-0.5 text-sm ${overdue ? 'text-danger' : 'text-text-muted'}`}>
              {label}
              {Number(note.amount) > 0 && (
                <span className="text-text-muted">
                  {' · '}
                  <Money value={Number(note.amount)} hidden={hidden} />
                </span>
              )}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={() => onToggleExpand(note.id)}
          aria-expanded={expanded}
          aria-label={`Más opciones: ${note.text}`}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text"
        >
          <MoreHorizontal size={20} aria-hidden="true" />
        </button>
      </div>

      {expanded && (
        <div className="animate-fade-in flex flex-wrap gap-2 px-12 pb-3">
          {!note.done && (
            <>
              <button type="button" className={ACTION_CLASS} onClick={() => onSnooze(note.id, 'hour')}>
                En 1 hora
              </button>
              <button type="button" className={ACTION_CLASS} onClick={() => onSnooze(note.id, 'tomorrow')}>
                Mañana
              </button>
              {note.due_at && (
                <button type="button" className={ACTION_CLASS} onClick={() => onSnooze(note.id, 'clear')}>
                  Quitar fecha
                </button>
              )}
            </>
          )}
          {onKeep && !note.fixed_id && !note.debt_id && !(Number(note.amount) > 0) && (
            <button type="button" className={ACTION_CLASS} onClick={() => onKeep(note.id)}>
              Guardar para siempre
            </button>
          )}
          <button type="button" className={`${ACTION_CLASS} text-text-muted`} onClick={() => onRemove(note.id)}>
            Eliminar
          </button>
        </div>
      )}
    </li>
  )
}

// Se resalta suavemente solo lo que quedó de días anteriores o una hora de hoy que ya pasó.
// Una nota de hoy sin hora específica no se marca.
function isPast(note, now) {
  if (!note.due_at) return false
  const due = new Date(note.due_at)
  if (note.has_time) return due < now
  return startOfDay(due) < startOfDay(now)
}
