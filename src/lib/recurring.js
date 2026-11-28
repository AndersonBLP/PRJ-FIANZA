import { addDays, localDateStr, startOfDay } from './dates.js'
import { dateForDay } from './budget.js'
import { createNote } from './notes.js'
import { debtCategory, fixedEstimate } from './plan.js'

// Pagos fijos (luz, agua, internet, casa...) y cuotas de préstamos se convierten en
// recordatorios: aparecen unos días antes en "Próximos" y avisan el día del pago.
// Al marcarlos como hechos, la app pregunta el monto (con el de la última vez escrito).

export const LEAD_DAYS = 7 // se crean 7 días antes
const LATE_DAYS = 3 // y si la app no se abrió, se crean hasta 3 días tarde

const lowerFirst = (text) => (text ? text.charAt(0).toLowerCase() + text.slice(1) : text)

export function recurringSources({ fixedPayments = [], debts = [], transactions = [] }) {
  const fixed = fixedPayments.map((f) => ({
    field: 'fixed_id', id: f.id, day: f.day_of_month, text: `Pagar ${lowerFirst(f.name)}`,
    amount: fixedEstimate(f, transactions), category_id: f.category_id,
  }))
  const loans = debts
    .filter((d) => Number(d.min_payment) > 0 && Number(d.balance) > 0 && d.due_date)
    .map((d) => ({
      field: 'debt_id', id: d.id, day: d.due_date, text: `Pagar ${d.name}`,
      amount: Number(d.min_payment), category_id: debtCategory(d),
    }))
  return [...fixed, ...loans]
}

// Notas que hay que crear ahora. Nunca repite una (ni siquiera si el usuario la borró).
export function recurringNotesToCreate({ fixedPayments, debts, transactions, notes, now = new Date(), reminderHour = 9 }) {
  const today = startOfDay(now)
  const from = addDays(today, -LATE_DAYS)
  const to = addDays(today, LEAD_DAYS)
  const created = []

  for (const source of recurringSources({ fixedPayments, debts, transactions })) {
    for (let y = from.getFullYear(), m = from.getMonth(); new Date(y, m, 1) <= to; m += 1) {
      const date = dateForDay(y, m, Number(source.day))
      if (date < from || date > to) continue
      const key = localDateStr(date)
      if (notes.some((n) => n[source.field] === source.id && n.occurrence === key)) continue
      const due = new Date(date.getFullYear(), date.getMonth(), date.getDate(), reminderHour, 0)
      // Mismo id y misma fecha de creación en todos los dispositivos: si el iPhone y la PC lo crean
      // a la vez, al sincronizar queda uno solo. Cualquier cambio real del usuario es más reciente.
      const stamp = `${key}T00:00:00.000Z`
      const note = createNote(
          {
            id: `rec-${source.field}-${source.id}-${key}`,
            text: source.text,
            dueAt: due.toISOString(),
            hasTime: false,
            extra: { [source.field]: source.id, occurrence: key, amount: source.amount || null, category_id: source.category_id },
          },
          now,
        )
      created.push({ ...note, created_at: stamp, updated_at: stamp })
    }
  }
  return created
}
