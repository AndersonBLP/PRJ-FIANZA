import { addDays, localDateStr, startOfDay } from './dates.js'
import { normalize } from './text.js'

// El ciclo del presupuesto va de un día de cobro al día anterior al siguiente cobro.
// - Con ingresos fijos, los días de cobro salen de ellos (ej. 14 y 28).
// - Sin ingresos fijos se usa el ajuste manual: quincenal (1 y 16) o mensual (un día).
// Si el mes no tiene ese día (ej. 30 en febrero), cuenta su último día.
export const DEFAULT_CYCLE = { type: 'biweekly', payday: 1 }

const clampDay = (day) => Math.min(31, Math.max(1, Math.round(Number(day)) || 1))

export function paydaysOf(cycle = DEFAULT_CYCLE) {
  if (Array.isArray(cycle.paydays) && cycle.paydays.length > 0) {
    return [...new Set(cycle.paydays.map(clampDay))].sort((a, b) => a - b)
  }
  if (cycle.type === 'monthly') return [clampDay(cycle.payday)]
  return [1, 16]
}

// Días de cobro: los de los ingresos fijos si hay; si no, los del ajuste manual.
export function cycleFromSettings(settings, incomes = []) {
  const days = incomes.filter((i) => !i.deleted_at).flatMap((i) => (i.schedule ?? []).map((e) => e.day))
  if (days.length > 0) return { paydays: days }
  return { type: settings?.budgetCycle === 'monthly' ? 'monthly' : 'biweekly', payday: Number(settings?.payday) || 1 }
}

const DAY_MS = 86_400_000
export const daysBetween = (a, b) => Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS)

export function dateForDay(year, month, day) {
  const last = new Date(year, month + 1, 0).getDate()
  return new Date(year, month, Math.min(day, last))
}

function shortDate(date) {
  return date.toLocaleDateString('es-DO', { day: 'numeric', month: 'short' })
}

function paydayDates(year, month, days) {
  const keys = new Set()
  const dates = []
  for (const offset of [-1, 0, 1, 2]) {
    for (const day of days) {
      const date = dateForDay(year, month + offset, day)
      const key = date.getTime()
      if (!keys.has(key)) {
        keys.add(key)
        dates.push(date)
      }
    }
  }
  return dates.sort((a, b) => a - b)
}

export function getCycleInfo(now = new Date(), cycle = DEFAULT_CYCLE) {
  const today = startOfDay(now)
  const days = paydaysOf(cycle)
  const dates = paydayDates(today.getFullYear(), today.getMonth(), days)
  const start = dates.filter((d) => d <= today).at(-1)
  const next = dates.find((d) => d > start)
  const end = addDays(next, -1)

  const label =
    start.getMonth() === end.getMonth()
      ? `${start.getDate()}-${end.getDate()} ${end.toLocaleString('es-DO', { month: 'short' })}`
      : `${shortDate(start)} al ${shortDate(end)}`
  const daysInCycle = daysBetween(start, end) + 1
  const daysElapsed = daysBetween(start, today) + 1
  return {
    paydays: days,
    name: days.length === 1 ? 'mes' : days.length === 2 ? 'quincena' : 'ciclo',
    start,
    end,
    label,
    daysInCycle,
    daysRemaining: Math.max(1, daysInCycle - daysElapsed),
  }
}

// "Quincena 14-27 nov", "Quincena del 28 nov al 13 dic", "Mes del 25 nov al 24 dic".
export function cycleTitle(info) {
  const name = info.name.charAt(0).toUpperCase() + info.name.slice(1)
  return `${name}${info.label.includes(' al ') ? ' del ' : ' '}${info.label}`
}

export function cycleTransactions(transactions, now = new Date(), cycle = DEFAULT_CYCLE) {
  const info = getCycleInfo(now, cycle)
  const from = localDateStr(info.start)
  const to = localDateStr(info.end)
  return transactions.filter((t) => t.date >= from && t.date <= to)
}

// Mensajes y tonos de la barra semanal. Nunca hay rojo ni lenguaje de alarma.
const TONES = {
  steady: { key: 'steady', message: 'Vas con buen ritmo. Todo en calma.' },
  gentle: { key: 'gentle', message: 'Esta semana conviene ir con calma.' },
  quiet: { key: 'quiet', message: 'Semana para cuidar los gastos, paso a paso.' },
}

// budget: lo que hay para el ciclo (el monto manual o lo que se cobra).
// committedTotal: pagos fijos del ciclo (suscripciones, luz, cuotas...), pagados o no.
// pendingCommitted: la parte de esos pagos que todavía no se pagó; se reserva desde ya.
export function computeBudget({ budget, transactions, now = new Date(), cycle = DEFAULT_CYCLE, committedTotal = 0, pendingCommitted = 0 }) {
  const info = getCycleInfo(now, cycle)
  const active = cycleTransactions(transactions, now, cycle)
  const spent = active.filter((t) => t.type === 'expense').reduce((sum, t) => sum + t.amount, 0)
  const available = budget - spent - pendingCommitted
  const dailyLimit = available > 0 ? available / info.daysRemaining : 0

  // Qué tan holgada está la semana comparada con un ritmo parejo de gasto
  // (lo que queda libre después de los pagos fijos, repartido en el ciclo).
  const free = budget - committedTotal
  const idealDaily = free > 0 ? free / info.daysInCycle : 0
  const weekDays = Math.min(7, info.daysRemaining)
  const weekAllowance = dailyLimit * weekDays
  const weekRatio = idealDaily > 0 ? Math.min(1, Math.max(0, dailyLimit / idealDaily)) : 0
  const tone = weekRatio >= 0.6 ? TONES.steady : weekRatio >= 0.3 ? TONES.gentle : TONES.quiet

  return {
    cycle: info,
    activeTransactions: active,
    spent,
    available,
    dailyLimit,
    weekDays,
    weekAllowance,
    weekRatio,
    tone,
  }
}

// Al pasar de quincenal a mensual (o al revés) se sugiere el monto equivalente.
export function convertBudget(amount, fromType, toType) {
  if (!(amount > 0) || fromType === toType) return amount
  const value = toType === 'monthly' ? amount * 2 : amount / 2
  return Math.round(value * 100) / 100
}

export function computeBalance(transactions) {
  return transactions.reduce((acc, tx) => (tx.type === 'income' ? acc + tx.amount : acc - tx.amount), 0)
}

export function expensesByCategory(transactions) {
  return transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => {
      acc[t.category_id] = (acc[t.category_id] || 0) + t.amount
      return acc
    }, {})
}

// Movimientos para el botón "Repetir": primero los que se repiten (mismo monto,
// categoría y nota, 2 veces o más en los últimos 60 días) y luego los más recientes.
// No incluye pagos de deudas ni cobros automáticos de suscripciones.
export function frequentEntries(transactions, type, now = new Date(), limit = 4) {
  const since = localDateStr(addDays(startOfDay(now), -60))
  const groups = new Map()

  for (const t of transactions) {
    if (t.type !== type || t.date < since || t.category_id === 'debt_payment') continue
    if ((t.note ?? '').startsWith('Suscripción:')) continue
    const key = `${t.category_id}|${t.amount}|${normalize(t.note).trim()}`
    const last = `${t.date}|${t.created_at ?? ''}`
    const group = groups.get(key)
    if (group) {
      group.count += 1
      if (last > group.last) group.last = last
    } else {
      groups.set(key, { key, amount: t.amount, categoryId: t.category_id, note: t.note ?? '', count: 1, last })
    }
  }

  const list = Array.from(groups.values())
  const repeated = list.filter((g) => g.count >= 2).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last))
  const recent = list.filter((g) => g.count < 2).sort((a, b) => b.last.localeCompare(a.last))
  return [...repeated, ...recent].slice(0, limit).map(({ key, amount, categoryId, note, count }) => ({ key, amount, categoryId, note, count }))
}
