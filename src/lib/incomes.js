import { addDays, localDateStr, startOfDay } from './dates.js'
import { dateForDay, daysBetween } from './budget.js'

// Un ingreso fijo:
// {
//   id, name: 'Sueldo', category_id: '5',
//   schedule: [{ day: 14, amount: 23456.78 }, { day: 28, amount: 23456.78 }],
//   overrides: { '2025-12-14': 21000 },   // un cobro puntual que llega distinto
//   snoozed:   { '2025-11-28': '2025-11-29' }, // "Aún no": no preguntar hasta esa fecha
//   created_at, updated_at, deleted_at
// }

export const liveIncomes = (incomes = []) => incomes.filter((i) => !i.deleted_at && (i.schedule ?? []).length > 0)

// Cobros esperados entre dos fechas (incluidas).
export function incomeOccurrences(incomes, from, to) {
  const start = startOfDay(from)
  const end = startOfDay(to)
  const result = []
  for (const income of liveIncomes(incomes)) {
    for (let y = start.getFullYear(), m = start.getMonth() - 1; new Date(y, m, 1) <= end; m += 1) {
      for (const entry of income.schedule) {
        const date = dateForDay(y, m, Number(entry.day))
        if (date < start || date > end) continue
        const key = localDateStr(date)
        const expected = Number(income.overrides?.[key] ?? entry.amount) || 0
        result.push({ income, key, date, expected, overridden: income.overrides?.[key] !== undefined })
      }
    }
  }
  return dedupe(result).sort((a, b) => a.date - b.date)
}

// Dos días del calendario pueden caer en la misma fecha (30 y 31 en febrero): se cuenta una vez.
function dedupe(list) {
  const seen = new Set()
  return list.filter((o) => {
    const id = `${o.income.id}|${o.key}`
    if (seen.has(id)) return false
    seen.add(id)
    return true
  })
}

// Movimiento que confirma un cobro: el creado desde la tarjeta "¿Ya te llegó?" o uno
// registrado a mano en Registrar con la misma categoría cerca de esa fecha.
export function findReceipt(occurrence, transactions, used = new Set()) {
  const exact = transactions.find(
    (t) => !used.has(t.id) && t.type === 'income' && t.income_id === occurrence.income.id && t.occurrence === occurrence.key,
  )
  if (exact) return exact
  return (
    transactions.find((t) => {
      if (used.has(t.id) || t.type !== 'income' || t.income_id) return false
      if (t.category_id !== occurrence.income.category_id) return false
      const diff = daysBetween(occurrence.date, new Date(`${t.date}T00:00:00`))
      return diff >= -3 && diff <= 5
    }) ?? null
  )
}

// Cobros del ciclo actual que ya debieron llegar y nadie confirmó.
export function pendingIncomeChecks(incomes, transactions, now, cycleInfo) {
  const today = startOfDay(now)
  const todayKey = localDateStr(today)
  const used = new Set()
  return incomeOccurrences(incomes, cycleInfo.start, today).filter((occurrence) => {
    const receipt = findReceipt(occurrence, transactions, used)
    if (receipt) {
      used.add(receipt.id)
      return false
    }
    const until = occurrence.income.snoozed?.[occurrence.key]
    return !(until && until > todayKey)
  })
}

export const tomorrowKey = (now = new Date()) => localDateStr(addDays(startOfDay(now), 1))
