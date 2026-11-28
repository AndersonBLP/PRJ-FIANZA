import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { recurringNotesToCreate } from '../lib/recurring'
import { KEYS, load, withLock } from '../lib/storage'

// Crea los recordatorios de pagos fijos y cuotas (7 días antes de cada pago).
// Corre al abrir la app, al volver a ella y cuando cambian los pagos fijos o las deudas.
// Usa un candado y lee las notas recién guardadas, para que dos pestañas abiertas
// a la vez no creen el mismo recordatorio dos veces.
export function useRecurringReminders() {
  const storeReady = useStore((s) => s.ready)
  const notesReady = useNotes((s) => s.ready)
  const fixedPayments = useStore((s) => s.fixedPayments)
  const debts = useStore((s) => s.debts)

  useEffect(() => {
    if (!storeReady || !notesReady) return undefined

    const run = () =>
      withLock('fianza-recurring', async () => {
        const { fixedPayments: fixed, debts: debtList, transactions, settings } = useStore.getState()
        const notes = await load(KEYS.notes, [])
        const created = recurringNotesToCreate({
          fixedPayments: fixed, debts: debtList, transactions, notes, reminderHour: settings.reminderHour,
        })
        if (created.length > 0) await useNotes.getState().setNotes([...created, ...notes])
      })

    run()
    const onVisible = () => document.visibilityState === 'visible' && run()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [storeReady, notesReady, fixedPayments, debts])
}
