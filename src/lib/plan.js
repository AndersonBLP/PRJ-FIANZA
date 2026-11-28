import { addDays, localDateStr, startOfDay } from './dates.js'
import { computeBudget, cycleFromSettings, cycleTransactions, dateForDay, getCycleInfo } from './budget.js'
import { findReceipt, incomeOccurrences, liveIncomes } from './incomes.js'
import { categoryById } from './categories.js'
import { normalize } from './text.js'

// Plan de un ciclo: lo que entra (cobros), lo que ya está comprometido (suscripciones,
// pagos fijos, cuotas y pagos planeados) y lo que queda libre para el día a día.

// Fechas de un día del mes (ej. el 5) dentro de un rango.
function monthlyDates(day, from, to) {
  const dates = []
  for (let y = from.getFullYear(), m = from.getMonth() - 1; new Date(y, m, 1) <= to; m += 1) {
    const date = dateForDay(y, m, Number(day))
    if (date >= from && date <= to) dates.push(date)
  }
  return dates
}

const inRange = (dateStr, from, to) => dateStr >= localDateStr(from) && dateStr <= localDateStr(to)

// Monto estimado de un pago fijo: lo último que se pagó o el aproximado que puso el usuario.
export function fixedEstimate(fixed, transactions) {
  const last = transactions
    .filter((t) => t.type === 'expense' && (t.fixed_id === fixed.id || normalize(t.note) === normalize(fixed.name)))
    .sort((a, b) => b.date.localeCompare(a.date))[0]
  return last?.amount ?? (Number(fixed.estimate) || 0)
}

export function debtCategory(debt) {
  return debt?.kind === 'loan' ? 'prestamos' : 'debt_payment'
}

function commitmentsFor({ from, to, transactions, subscriptions, fixedPayments, debts, notes }) {
  const list = []
  const findNote = (field, id, key) => notes.find((n) => !n.deleted_at && n[field] === id && n.occurrence === key)

  for (const sub of subscriptions) {
    for (const date of monthlyDates(sub.day_of_month, from, to)) {
      const key = localDateStr(date)
      const paidTx = transactions.find(
        (t) => t.type === 'expense' && t.date === key && (t.subscription_id === sub.id || t.note === `Suscripción: ${sub.name}`),
      )
      list.push({
        key: `sub-${sub.id}-${key}`, kind: 'subscription', source: sub, name: sub.name, date, dateKey: key,
        amount: paidTx?.amount ?? (Number(sub.amount) || 0), estimated: false, paid: Boolean(paidTx),
      })
    }
  }

  for (const fixed of fixedPayments) {
    const estimate = fixedEstimate(fixed, transactions)
    for (const date of monthlyDates(fixed.day_of_month, from, to)) {
      const key = localDateStr(date)
      const paidTx = transactions.find((t) => t.fixed_id === fixed.id && t.occurrence === key)
      const paid = Boolean(paidTx) || Boolean(findNote('fixed_id', fixed.id, key)?.done)
      list.push({
        key: `fixed-${fixed.id}-${key}`, kind: 'fixed', source: fixed, name: fixed.name, date, dateKey: key,
        amount: paidTx?.amount ?? estimate, estimated: !paidTx, paid,
        // Pagado antes de que empiece el ciclo: ese dinero ya salió del ciclo anterior.
        paidEarly: Boolean(paidTx) && !inRange(paidTx.date, from, to),
      })
    }
  }

  for (const debt of debts) {
    if (!(Number(debt.min_payment) > 0) || !(Number(debt.balance) > 0) || !debt.due_date) continue
    for (const date of monthlyDates(debt.due_date, from, to)) {
      const key = localDateStr(date)
      const paidTx = transactions.find((t) => t.debt_id === debt.id && inRange(t.date, from, to))
      const paid = Boolean(paidTx) || Boolean(findNote('debt_id', debt.id, key)?.done)
      list.push({
        key: `debt-${debt.id}-${key}`, kind: 'debt', source: debt, name: debt.name, date, dateKey: key,
        amount: paidTx?.amount ?? Number(debt.min_payment), estimated: false, paid,
      })
    }
  }

  for (const note of notes) {
    if (note.deleted_at || !(Number(note.amount) > 0) || !note.due_at || note.fixed_id || note.debt_id) continue
    const date = startOfDay(new Date(note.due_at))
    if (date < from || date > to) continue
    list.push({
      key: `note-${note.id}`, kind: 'planned', source: note, name: note.text, date, dateKey: localDateStr(date),
      amount: Number(note.amount), estimated: false, paid: Boolean(note.done),
    })
  }

  return list.sort((a, b) => a.date - b.date || a.name.localeCompare(b.name))
}

export function commitmentIcon(item) {
  if (item.kind === 'subscription') return null // se dibuja con el logo de la plataforma
  if (item.kind === 'debt') return categoryById(debtCategory(item.source))?.icon ?? '💳'
  const category = categoryById(item.source.category_id)
  return category?.icon ?? '📅'
}

export function buildPlan({ cycle, now = new Date(), incomes = [], transactions = [], subscriptions = [], fixedPayments = [], debts = [], notes = [] }) {
  const from = cycle.start
  const to = cycle.end
  const today = startOfDay(now)

  const used = new Set()
  const incomeLines = incomeOccurrences(incomes, from, to).map((occurrence) => {
    const receipt = findReceipt(occurrence, transactions, used)
    if (receipt) used.add(receipt.id)
    return {
      ...occurrence,
      amount: receipt?.amount ?? occurrence.expected,
      receipt,
      status: receipt ? 'received' : occurrence.date <= today ? 'pending' : 'expected',
    }
  })
  // Ingresos registrados a mano en el ciclo que no corresponden a un cobro fijo.
  const extraIncome = transactions
    .filter((t) => t.type === 'income' && !used.has(t.id) && inRange(t.date, from, to))
    .reduce((sum, t) => sum + t.amount, 0)

  const commitments = commitmentsFor({ from, to, transactions, subscriptions, fixedPayments, debts, notes })
  const committedTotal = commitments.filter((c) => !c.paidEarly).reduce((sum, c) => sum + c.amount, 0)
  const pendingCommitted = commitments.filter((c) => !c.paid).reduce((sum, c) => sum + c.amount, 0)
  const incomeTotal = incomeLines.reduce((sum, l) => sum + l.amount, 0) + extraIncome

  return { cycle, incomeLines, extraIncome, incomeTotal, commitments, committedTotal, pendingCommitted }
}

// Resumen completo de "Dinero": ciclo actual (con la barra de la semana) y el próximo.
// mode: 'auto' (con ingresos fijos), 'manual' (monto por ciclo) o 'none' (sin configurar).
export function summarizeMoney({ now = new Date(), settings, budget = 0, incomes = [], transactions = [], subscriptions = [], fixedPayments = [], debts = [], notes = [] }) {
  const live = liveIncomes(incomes)
  const mode = live.length > 0 ? 'auto' : budget > 0 ? 'manual' : 'none'
  const cycle = cycleFromSettings(settings, live)
  const sources = { incomes: live, transactions, subscriptions, fixedPayments, debts, notes, now }

  const currentInfo = getCycleInfo(now, cycle)
  const nextInfo = getCycleInfo(addDays(currentInfo.end, 1), cycle)
  const current = buildPlan({ ...sources, cycle: currentInfo })
  const next = buildPlan({ ...sources, cycle: nextInfo })

  const base = mode === 'auto' ? current.incomeTotal : budget
  const bar = computeBudget({
    budget: base, transactions, now, cycle,
    committedTotal: current.committedTotal, pendingCommitted: current.pendingCommitted,
  })

  const nextBase = mode === 'auto' ? next.incomeTotal : budget
  const nextSpendable = nextBase - next.committedTotal
  return {
    mode,
    cycle,
    current: { ...current, base, bar, activeTransactions: cycleTransactions(transactions, now, cycle) },
    next: {
      ...next,
      base: nextBase,
      spendable: nextSpendable,
      perDay: nextSpendable > 0 ? nextSpendable / nextInfo.daysInCycle : 0,
      ratio: nextBase > 0 ? Math.max(0, Math.min(1, nextSpendable / nextBase)) : 0,
    },
  }
}
