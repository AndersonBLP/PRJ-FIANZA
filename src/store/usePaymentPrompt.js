import { create } from 'zustand'
import { paymentSuggestion } from '../lib/parseExpense.js'
import { useStore } from './useStore.js'

// Pregunta "¿Anoto cuánto pagaste?" al marcar como hecha una tarea de pago.
// Sirve para tareas escritas a mano ("Pagar la luz"), pagos planeados con monto,
// recordatorios de pagos fijos y cuotas de préstamos (que además bajan el saldo).
export const usePaymentPrompt = create((set) => ({
  prompt: null, // { note, amount, categoryId, fixedId, debtId, occurrence }

  // Recibe la nota completa. Devuelve true si se abrió la pregunta.
  ask: (note) => {
    if (!note) return false
    const suggestion = paymentSuggestion(note.text, useStore.getState().transactions)
    const linked = note.fixed_id || note.debt_id || Number(note.amount) > 0
    if (!suggestion && !linked) return false

    const debt = note.debt_id ? useStore.getState().debts.find((d) => d.id === note.debt_id) : null
    set({
      prompt: {
        note: debt?.name ?? suggestion?.note ?? note.text,
        amount: Number(note.amount) > 0 ? Number(note.amount) : (suggestion?.amount ?? null),
        categoryId: note.category_id ?? suggestion?.categoryId ?? 'otros',
        fixedId: note.fixed_id ?? null,
        debtId: debt?.id ?? null,
        occurrence: note.occurrence ?? null,
      },
    })
    return true
  },

  dismiss: () => set({ prompt: null }),
}))
