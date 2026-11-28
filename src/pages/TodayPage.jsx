import { useState } from 'react'
import { ChevronDown, CreditCard } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { usePaymentPrompt } from '../store/usePaymentPrompt'
import { useSaved } from '../store/useSaved'
import { useNavigate } from 'react-router-dom'
import { useNow } from '../hooks/useNow'
import { useToast } from '../hooks/useToast'
import { DONE_KEEP_DAYS, groupNotes, upcomingCharges } from '../lib/notes'
import { formatDueLabel, formatLongDate, greeting } from '../lib/dates'
import QuickInbox from '../components/QuickInbox'
import NoteRow from '../components/NoteRow'
import BudgetGlance from '../components/BudgetGlance'
import IncomeCheck from '../components/IncomeCheck'
import NotificationNudge from '../components/NotificationNudge'
import CloudNudge from '../components/CloudNudge'
import PrivacyToggle from '../components/PrivacyToggle'
import Money from '../components/Money'
import Toast from '../components/Toast'

function Section({ id, title, children }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-1 px-1 text-sm font-semibold uppercase tracking-wider text-text-muted">
        {title}
      </h2>
      {children}
    </section>
  )
}

export default function TodayPage() {
  const now = useNow()
  const { toast, show, dismiss } = useToast()
  const [expandedId, setExpandedId] = useState(null)
  const [showDone, setShowDone] = useState(false)

  const notes = useNotes((s) => s.notes)
  const toggleDone = useNotes((s) => s.toggleDone)
  const snooze = useNotes((s) => s.snooze)
  const removeNote = useNotes((s) => s.removeNote)
  const restoreNote = useNotes((s) => s.restoreNote)
  const subscriptions = useStore((s) => s.subscriptions)
  const hidden = useStore((s) => s.settings.hideAmounts)
  const reminderHour = useStore((s) => s.settings.reminderHour)
  const deleteTransaction = useStore((s) => s.deleteTransaction)
  const askPayment = usePaymentPrompt((s) => s.ask)
  const addSaved = useSaved((s) => s.addItem)
  const removeSaved = useSaved((s) => s.removeItem)
  const navigate = useNavigate()

  const groups = groupNotes(notes, now)
  const charges = upcomingCharges(subscriptions, now)
  const upcoming = [
    ...groups.upcoming.map((note) => ({ kind: 'note', key: note.id, when: new Date(note.due_at), note })),
    ...charges.map((charge) => ({ kind: 'charge', key: `charge-${charge.id}`, when: charge.date, charge })),
  ].sort((a, b) => a.when - b.when)

  const hasOpenReminders = [...groups.today, ...groups.upcoming].length > 0
  const isEmpty = groups.today.length + upcoming.length + groups.loose.length === 0

  const handleSaved = (saved) => {
    if (saved.kind === 'error') {
      show(saved.message)
      return
    }
    if (saved.kind === 'saved') {
      show('Guardado para siempre', { label: 'Ver', onClick: () => navigate('/guardado') })
      return
    }
    if (saved.kind === 'expense') {
      const { tx, category } = saved
      const kind = tx.type === 'income' ? 'Ingreso' : 'Gasto'
      show(`${kind} registrado en ${category?.name ?? 'Otros'}`, { label: 'Deshacer', onClick: () => deleteTransaction(tx.id) })
      return
    }
    const { note } = saved
    const message = note.due_at
      ? `Guardado · ${formatDueLabel(note.due_at, note.has_time, new Date())}`
      : 'Guardado en notas sueltas'
    show(message, { label: 'Deshacer', onClick: () => removeNote(note.id) })
  }

  const handleDone = (id) => {
    const note = notes.find((n) => n.id === id)
    toggleDone(id)
    setExpandedId(null)
    if (note?.done) return
    // Si era un pago, la pregunta "¿Anoto cuánto pagaste?" reemplaza el aviso.
    if (askPayment(note)) return
    show('Hecho. Un pendiente menos.', { label: 'Deshacer', onClick: () => toggleDone(id) })
  }

  const handleSnooze = (id, kind) => {
    snooze(id, kind, reminderHour)
    setExpandedId(null)
    const messages = { hour: 'Te lo recuerdo en 1 hora', tomorrow: 'Te lo recuerdo mañana', clear: 'Fecha quitada' }
    show(messages[kind])
  }

  // Una nota que no es un pendiente pasa a Guardado (y sale de Hoy).
  const handleKeep = (id) => {
    const note = notes.find((n) => n.id === id)
    if (!note) return
    const item = addSaved({ text: note.text })
    removeNote(id)
    setExpandedId(null)
    show('Movida a Guardado', {
      label: 'Deshacer',
      onClick: () => {
        restoreNote(id)
        removeSaved(item.id)
      },
    })
  }

  const handleRemove = (id) => {
    removeNote(id)
    setExpandedId(null)
    show('Nota eliminada', { label: 'Deshacer', onClick: () => restoreNote(id) })
  }

  const renderNote = (note) => (
    <NoteRow
      key={note.id}
      note={note}
      now={now}
      hidden={hidden}
      expanded={expandedId === note.id}
      onToggleExpand={(id) => setExpandedId((current) => (current === id ? null : id))}
      onToggleDone={handleDone}
      onSnooze={handleSnooze}
      onRemove={handleRemove}
      onKeep={handleKeep}
    />
  )

  return (
    <main className="flex-1 space-y-5 overflow-y-auto px-4 pb-10 pt-4">
      <header className="flex items-start justify-between px-1">
        <div>
          <h1 className="text-2xl font-semibold text-text">{greeting(now)}</h1>
          <p className="text-sm text-text-muted">{formatLongDate(now)}</p>
        </div>
        <PrivacyToggle />
      </header>

      <QuickInbox onSaved={handleSaved} />

      <IncomeCheck onDone={show} />

      <CloudNudge />
      <NotificationNudge hasReminders={hasOpenReminders} />
      <BudgetGlance />

      {isEmpty && (
        <p className="px-1 py-6 text-center text-text-muted">
          Todo en calma por ahora. Anota lo que se te ocurra arriba y yo me acuerdo por ti.
        </p>
      )}

      {groups.today.length > 0 && (
        <Section id="sec-today" title="Para hoy">
          <ul>{groups.today.map(renderNote)}</ul>
        </Section>
      )}

      {upcoming.length > 0 && (
        <Section id="sec-upcoming" title="Próximos">
          <ul>
            {upcoming.map((item) =>
              item.kind === 'note' ? (
                renderNote(item.note)
              ) : (
                <li key={item.key} className="flex items-start gap-1">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center text-text-muted" aria-hidden="true">
                    <CreditCard size={20} />
                  </span>
                  <div className="min-w-0 flex-1 py-2.5">
                    <p className="text-base leading-snug text-text">Se cobra {item.charge.name}</p>
                    <p className="mt-0.5 text-sm text-text-muted">
                      {formatDueLabel(item.charge.date.toISOString(), false, now)} ·{' '}
                      <Money value={item.charge.amount} hidden={hidden} />
                    </p>
                  </div>
                </li>
              ),
            )}
          </ul>
        </Section>
      )}

      {groups.loose.length > 0 && (
        <Section id="sec-loose" title="Notas sueltas">
          <ul>{groups.loose.map(renderNote)}</ul>
        </Section>
      )}

      {groups.done.length > 0 && (
        <section aria-label="Hechas">
          <button
            type="button"
            onClick={() => setShowDone((v) => !v)}
            aria-expanded={showDone}
            className="flex min-h-10 items-center gap-1 px-1 text-sm text-text-muted hover:text-text"
          >
            Hechas ({groups.done.length})
            <ChevronDown size={16} className={showDone ? 'rotate-180' : ''} aria-hidden="true" />
          </button>
          {showDone && (
            <>
              <p className="px-1 pb-1 text-xs text-text-muted">Se despejan solas después de {DONE_KEEP_DAYS} días.</p>
              <ul>{groups.done.map(renderNote)}</ul>
            </>
          )}
        </section>
      )}

      <Toast toast={toast} onDismiss={dismiss} />
    </main>
  )
}
