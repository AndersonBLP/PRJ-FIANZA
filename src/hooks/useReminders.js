import { useEffect } from 'react'
import { useNotes } from '../store/useNotes'
import { dueReminders, gentleMessage } from '../lib/notes'
import { showSystemNotification } from '../lib/notify'

const CHECK_EVERY_MS = 20_000

// Revisa cada pocos segundos si llegó la hora de alguna nota.
// - App visible: el aviso aparece como tarjeta suave dentro de la app (ReminderBanner).
// - App en segundo plano: además se envía una notificación del sistema.
// Mientras la app esté totalmente cerrada no hay JavaScript corriendo; los avisos
// pendientes se muestran apenas se vuelve a abrir.
export function useReminders() {
  const ready = useNotes((s) => s.ready)

  useEffect(() => {
    if (!ready) return undefined

    const check = () => {
      const { notes, markNotified } = useNotes.getState()
      const now = new Date()
      const due = dueReminders(notes, now)
      if (due.length === 0) return

      markNotified(due.map((n) => n.id))
      if (document.visibilityState !== 'visible') {
        due.forEach((note) => showSystemNotification({ ...gentleMessage(note, now), tag: note.id }))
      }
    }

    check()
    const timer = setInterval(check, CHECK_EVERY_MS)
    // También al cambiar las notas (por ejemplo, desde otra pestaña o el simulador).
    const unsubscribe = useNotes.subscribe((state, previous) => {
      if (state.notes !== previous.notes) check()
    })
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      clearInterval(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [ready])
}
