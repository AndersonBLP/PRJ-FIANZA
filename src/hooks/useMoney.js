import { useMemo } from 'react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { summarizeMoney } from '../lib/plan'
import { useNow } from './useNow'

// Resumen de dinero (ciclo actual y próximo) a partir de todo lo guardado.
export function useMoney() {
  const now = useNow()
  const settings = useStore((s) => s.settings)
  const budget = useStore((s) => s.budget)
  const incomes = useStore((s) => s.incomes)
  const transactions = useStore((s) => s.transactions)
  const subscriptions = useStore((s) => s.subscriptions)
  const fixedPayments = useStore((s) => s.fixedPayments)
  const debts = useStore((s) => s.debts)
  const notes = useNotes((s) => s.notes)

  return useMemo(
    () => summarizeMoney({ now, settings, budget, incomes, transactions, subscriptions, fixedPayments, debts, notes }),
    [now, settings, budget, incomes, transactions, subscriptions, fixedPayments, debts, notes],
  )
}
