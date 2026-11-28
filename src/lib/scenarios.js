import { v4 as uuidv4 } from 'uuid'
import { createNote } from './notes.js'
import { getCycleInfo } from './budget.js'
import { addDays, localDateStr, startOfDay } from './dates.js'
import { buildPlan, debtCategory } from './plan.js'
import { incomeOccurrences } from './incomes.js'
import { createSavedItem } from './saved.js'

// Datos de ejemplo para el simulador. Todo se calcula a partir de "now", así cada
// escenario se ve igual sin importar el día del mes en que se abra.
// Usan ingresos fijos los días 14 y 28, como el caso real que motivó la función.

export const SCENARIOS = [
  { id: 'empty', label: 'Primer uso', description: 'Sin datos. Así ve la app alguien que recién la instala.' },
  { id: 'calm', label: 'Quincena tranquila', description: 'Sueldo los días 14 y 28, pagos fijos, un préstamo y gastos a buen ritmo.' },
  { id: 'tight', label: 'Quincena justa', description: 'Queda poco: tono ámbar y mensajes de calma.' },
  { id: 'low', label: 'Casi al límite', description: 'Muy poco disponible: barra gris cálida, sin alarmas.' },
]

// Qué tan holgado queda el límite diario frente a un ritmo parejo (ver computeBudget).
const RATIO = { calm: 0.85, tight: 0.45, low: 0.12 }
const SALARY = 23456.78
const PAYDAYS = [14, 28]

const EXPENSES = [
  { category_id: 'super', note: 'Supermercado', share: 0.34 },
  { category_id: '2', note: 'Gasolina', share: 0.18 },
  { category_id: 'pedidos', note: 'PedidosYa', share: 0.14 },
  { category_id: '1', note: 'Almuerzo', share: 0.14 },
  { category_id: 'uber', note: 'Uber', share: 0.1 },
  { category_id: '4', note: 'Cine', share: 0.1 },
]

const at = (day, hour, minute = 0) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute)
const iso = (now) => now.toISOString()

function tx(fields, now) {
  return { id: uuidv4(), is_synced: false, created_at: iso(now), note: '', ...fields }
}

// Día del mes que cae "offset" días después de hoy.
const dayIn = (today, offset) => addDays(today, offset).getDate()

function sources(now) {
  const today = startOfDay(now)
  const monthKey = `${now.getFullYear()}-${now.getMonth() + 1}`
  const created = iso(now)

  const incomes = [
    {
      id: uuidv4(), name: 'Sueldo', category_id: '5',
      schedule: PAYDAYS.map((day) => ({ day, amount: SALARY })),
      overrides: {}, snoozed: {}, created_at: created, updated_at: created, deleted_at: null,
    },
  ]

  const sub = (platform, name, amount, category_id, offset) => {
    const day = dayIn(today, offset)
    // Si el día ya pasó este mes, ese cobro ya se hizo: así no se crea uno al abrir la app.
    return { id: uuidv4(), platform, name, amount, category_id, day_of_month: day, last_processed: day <= today.getDate() ? monthKey : null, created_at: created }
  }
  const subscriptions = [
    sub('netflix', 'Netflix', 650, 'suscripciones', 3),
    sub('spotify', 'Spotify', 330, 'suscripciones', 9),
    sub('smartfit', 'SmartFit', 1900, 'gym', 16),
  ]

  const fixed = (name, category_id, offset, estimate) => ({ id: uuidv4(), name, category_id, day_of_month: dayIn(today, offset), estimate, created_at: created })
  const fixedPayments = [fixed('Luz', '3', 2, 1500), fixed('Internet', '3', 11, 1850), fixed('Agua', '3', 20, 450)]

  const debts = [
    { id: uuidv4(), kind: 'loan', name: 'Préstamo personal', balance: 155000, annual_interest_rate: 0, min_payment: 7750, due_date: dayIn(today, 6), created_at: created },
    { id: uuidv4(), kind: 'card', name: 'Tarjeta de crédito', balance: 42000, annual_interest_rate: 60, min_payment: 2500, due_date: dayIn(today, 13), created_at: created },
  ]

  return { incomes, subscriptions, fixedPayments, debts }
}

function notes(now) {
  const today = startOfDay(now)
  const later = new Date(now.getTime() + 90 * 60_000)
  const laterToday = later.getDate() === now.getDate() ? later : at(today, 23, 59)
  const yesterday = addDays(today, -1)

  const make = (text, dueAt = null, hasTime = false, extra = {}) => createNote({ text, dueAt: dueAt?.toISOString() ?? null, hasTime, extra }, now)
  const done = { ...make('Revisar el estado de cuenta', yesterday), done: true, done_at: at(yesterday, 18).toISOString() }

  return [
    make('Llamar al banco por la tarjeta', laterToday, true),
    make('Revisar correo del trabajo', at(addDays(today, 1), 9), true),
    make('Cita con el dentista', at(addDays(today, 3), 16), true),
    make('Pagar seguro del carro', at(addDays(today, 18), 9), false, { amount: 3200, category_id: '2' }),
    make('Ideas para el cumpleaños de mamá'),
    make('Comprar bombillos para la cocina'),
    done,
  ]
}

// Movimientos del ciclo actual: el cobro confirmado, los pagos fijos que ya pasaron
// y gastos del día a día calculados para que la barra muestre el tono del escenario.
function cycleTransactions(kind, now, data, noteList) {
  const cycle = getCycleInfo(now, { paydays: PAYDAYS })
  const today = startOfDay(now)
  const list = []

  for (const occurrence of incomeOccurrences(data.incomes, cycle.start, today)) {
    list.push(tx({ amount: occurrence.expected, type: 'income', category_id: '5', note: 'Sueldo', date: occurrence.key, income_id: occurrence.income.id, occurrence: occurrence.key }, now))
  }

  const plan = buildPlan({ cycle, now, ...data, transactions: list, notes: noteList })
  for (const item of plan.commitments) {
    if (item.date >= today || item.kind === 'planned') continue
    const base = { amount: item.amount, type: 'expense', date: item.dateKey }
    if (item.kind === 'subscription') list.push(tx({ ...base, category_id: item.source.category_id, note: `Suscripción: ${item.name}`, subscription_id: item.source.id }, now))
    if (item.kind === 'fixed') list.push(tx({ ...base, category_id: item.source.category_id, note: item.name, fixed_id: item.source.id, occurrence: item.dateKey }, now))
    if (item.kind === 'debt') list.push(tx({ ...base, category_id: debtCategory(item.source), note: `Pago a ${item.name}`, debt_id: item.source.id }, now))
  }

  // Gasto libre necesario para que lo disponible quede en RATIO del ritmo parejo.
  const base = plan.incomeTotal
  const free = base - plan.committedTotal
  const target = RATIO[kind] * (free / cycle.daysInCycle) * cycle.daysRemaining
  const spent = Math.max(0, Math.round(free - target))

  const elapsed = Math.round((today - cycle.start) / 86_400_000) + 1
  let assigned = 0
  EXPENSES.forEach((item, index) => {
    const last = index === EXPENSES.length - 1
    const amount = last ? spent - assigned : Math.round(spent * item.share)
    assigned += amount
    const date = addDays(cycle.start, Math.floor((index * elapsed) / EXPENSES.length))
    list.push(tx({ amount, type: 'expense', category_id: item.category_id, note: item.note, date: localDateStr(date) }, now))
  })
  return list.sort((a, b) => b.date.localeCompare(a.date))
}

// Notas para siempre de ejemplo (solo texto: las fotos y audios se prueban a mano).
function savedItems(now) {
  const make = (text, daysAgo, pinned = false) => ({
    ...createSavedItem({ text }, new Date(now.getTime() - daysAgo * 86_400_000)),
    pinned,
  })
  return [
    make('Tallas: Leo zapatos 32, camisa 8. Ana zapatos 37.', 40, true),
    make('Moro de guandules de mamá:\n- 2 tazas de arroz\n- 1 lata de guandules\n- sofrito, ajo y cilantro\n- caldo de pollo\nSofreír, echar los guandules, el arroz y el caldo. Tapar a fuego bajo 25 minutos.', 20),
    make('Parqueo del centro comercial: nivel 3, columna B7.', 1),
    make('Mecánico de confianza: Taller Don Ramón, Av. Duarte casi esquina Paris.', 9),
  ]
}

// Devuelve los datos completos del escenario y los ajustes que conviene cambiar.
export function buildScenario(kind, now = new Date()) {
  if (kind === 'empty') {
    return {
      data: { transactions: [], debts: [], subscriptions: [], notes: [], incomes: [], fixedPayments: [], saved: [], budget: 0 },
      settings: { hideAmounts: true, nudgeDismissed: false, lastBackupAt: null },
    }
  }
  if (!(kind in RATIO)) throw new Error(`Escenario desconocido: ${kind}`)

  const data = sources(now)
  const noteList = notes(now)
  return {
    data: { ...data, budget: 0, notes: noteList, saved: savedItems(now), transactions: cycleTransactions(kind, now, data, noteList) },
    settings: {},
  }
}

// Nota cuyo aviso salta en "inSeconds" segundos (0 = ahora mismo).
export function reminderNote(now = new Date(), inSeconds = 0, text = 'Tomar agua y estirar un poco') {
  const createdAt = new Date(now.getTime() - 1000)
  return createNote({ text, dueAt: new Date(now.getTime() + inSeconds * 1000).toISOString(), hasTime: true }, createdAt)
}
