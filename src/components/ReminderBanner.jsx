import { BellRing } from 'lucide-react'
import { useNotes } from '../store/useNotes'
import { useStore } from '../store/useStore'
import { usePaymentPrompt } from '../store/usePaymentPrompt'
import { gentleMessage, pendingAlerts } from '../lib/notes'

const BUTTON = 'min-h-10 rounded-xl px-3 text-sm font-medium transition-colors'

// Tarjeta suave que aparece arriba, en cualquier pantalla, cuando llega la hora de una nota.
export default function ReminderBanner() {
  const notes = useNotes((s) => s.notes)
  const toggleDone = useNotes((s) => s.toggleDone)
  const snooze = useNotes((s) => s.snooze)
  const acknowledge = useNotes((s) => s.acknowledge)
  const reminderHour = useStore((s) => s.settings.reminderHour)
  const askPayment = usePaymentPrompt((s) => s.ask)

  const alerts = pendingAlerts(notes)
  if (alerts.length === 0) return null

  const note = alerts[0]
  const message = gentleMessage(note)

  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Recordatorio"
      className="animate-slide-down mx-3 mt-3 rounded-2xl border border-warning/30 bg-warning/10 p-4"
    >
      <div className="flex items-start gap-3">
        <BellRing size={20} className="mt-0.5 shrink-0 text-warning" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="break-words text-sm leading-snug text-text">{message.body}</p>
          {alerts.length > 1 && (
            <p className="mt-1 text-xs text-text-muted">y {alerts.length - 1} más esperando con calma</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            toggleDone(note.id)
            askPayment(note)
          }}
          className={`${BUTTON} bg-success/20 text-success hover:bg-success/30`}
        >
          Listo
        </button>
        <button
          type="button"
          onClick={() => snooze(note.id, 'hour', reminderHour)}
          className={`${BUTTON} bg-white/10 text-text hover:bg-white/15`}
        >
          Recuérdame en 1 hora
        </button>
        <button
          type="button"
          onClick={() => snooze(note.id, 'tomorrow', reminderHour)}
          className={`${BUTTON} bg-white/10 text-text hover:bg-white/15`}
        >
          Mañana
        </button>
        <button
          type="button"
          onClick={() => acknowledge(note.id)}
          className={`${BUTTON} text-text-muted hover:text-text`}
        >
          Ahora no
        </button>
      </div>
    </section>
  )
}
