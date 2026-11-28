import test from 'node:test'
import assert from 'node:assert/strict'
import { getCycleInfo, cycleFromSettings } from './budget.js'
import { incomeOccurrences, findReceipt, pendingIncomeChecks } from './incomes.js'
import { buildPlan, summarizeMoney, fixedEstimate } from './plan.js'
import { recurringNotesToCreate } from './recurring.js'
import { platformOf, platformIcon, platformCategory } from './platforms.js'
import { guessCategory } from './categories.js'
import { extractPlannedAmount, parseExpense, paymentSuggestion } from './parseExpense.js'
import { localDateStr } from './dates.js'
import { DEFAULT_SETTINGS_FOR_TESTS as SETTINGS } from './testSettings.js'

const range = (info) => `${localDateStr(info.start)} → ${localDateStr(info.end)}`
const sueldo = (overrides = {}) => ({
  id: 'sueldo', name: 'Sueldo', category_id: '5',
  schedule: [{ day: 14, amount: 23456.78 }, { day: 28, amount: 22980.1 }],
  overrides, snoozed: {},
})

// ---------- Ciclo por días de cobro

test('cobro los días 14 y 28: el ciclo va de cobro a cobro', () => {
  const cycle = { paydays: [14, 28] }
  assert.equal(range(getCycleInfo(new Date(2025, 10, 27), cycle)), '2025-11-14 → 2025-11-27')
  assert.equal(range(getCycleInfo(new Date(2025, 10, 28), cycle)), '2025-11-28 → 2025-12-13')
  assert.equal(range(getCycleInfo(new Date(2025, 11, 5), cycle)), '2025-11-28 → 2025-12-13')
  assert.equal(range(getCycleInfo(new Date(2025, 0, 10), cycle)), '2024-12-28 → 2025-01-13')
  const info = getCycleInfo(new Date(2025, 10, 28), cycle)
  assert.equal(info.label, '28 nov al 13 dic')
  assert.equal(info.name, 'quincena')
  assert.equal(info.daysInCycle, 16)
})

test('15 y 30: en febrero el 30 pasa al 28', () => {
  const cycle = { paydays: [30, 15] }
  assert.equal(range(getCycleInfo(new Date(2025, 1, 20), cycle)), '2025-02-15 → 2025-02-27')
  assert.equal(range(getCycleInfo(new Date(2025, 1, 28), cycle)), '2025-02-28 → 2025-03-14')
})

test('con ingresos fijos, los días de cobro salen de ellos', () => {
  assert.deepEqual(cycleFromSettings(SETTINGS, [sueldo()]), { paydays: [14, 28] })
  assert.deepEqual(cycleFromSettings(SETTINGS, [{ ...sueldo(), deleted_at: 'x' }]), { type: 'biweekly', payday: 1 })
  // Quincenal sin ingresos sigue siendo 1-15 y 16-fin, como antes.
  assert.equal(range(getCycleInfo(new Date(2025, 0, 20), cycleFromSettings(SETTINGS))), '2025-01-16 → 2025-01-31')
  assert.equal(getCycleInfo(new Date(2025, 0, 20)).label, '16-31 ene')
})

// ---------- Ingresos fijos

test('cada fecha de cobro tiene su propio monto, y se puede cambiar uno puntual', () => {
  const list = incomeOccurrences([sueldo({ '2025-12-14': 21000 })], new Date(2025, 10, 1), new Date(2025, 11, 31))
  assert.deepEqual(list.map((o) => `${o.key} ${o.expected}`), [
    '2025-11-14 23456.78', '2025-11-28 22980.1', '2025-12-14 21000', '2025-12-28 22980.1',
  ])
  assert.equal(list[2].overridden, true)
})

test('un cobro se confirma con el botón o con un ingreso registrado a mano cerca de la fecha', () => {
  const [occ] = incomeOccurrences([sueldo()], new Date(2025, 10, 28), new Date(2025, 10, 28))
  const exact = { id: 'a', type: 'income', income_id: 'sueldo', occurrence: '2025-11-28', amount: 22000, date: '2025-11-28' }
  const manual = { id: 'b', type: 'income', category_id: '5', amount: 22980.1, date: '2025-11-29' }
  const tooFar = { id: 'c', type: 'income', category_id: '5', amount: 22980.1, date: '2025-12-10' }
  assert.equal(findReceipt(occ, [exact]).id, 'a')
  assert.equal(findReceipt(occ, [manual]).id, 'b')
  assert.equal(findReceipt(occ, [tooFar]), null)
})

test('"¿Ya te llegó?" aparece el día del cobro y se calla con "Aún no" hasta mañana', () => {
  const now = new Date(2025, 10, 28, 10)
  const cycle = getCycleInfo(now, { paydays: [14, 28] })
  assert.deepEqual(pendingIncomeChecks([sueldo()], [], now, cycle).map((o) => o.key), ['2025-11-28'])
  const snoozed = { ...sueldo(), snoozed: { '2025-11-28': '2025-11-29' } }
  assert.equal(pendingIncomeChecks([snoozed], [], now, cycle).length, 0)
  assert.equal(pendingIncomeChecks([snoozed], [], new Date(2025, 10, 29, 9), getCycleInfo(new Date(2025, 10, 29), { paydays: [14, 28] })).length, 1)
  const received = [{ id: 'r', type: 'income', income_id: 'sueldo', occurrence: '2025-11-28', amount: 22980.1, date: '2025-11-28' }]
  assert.equal(pendingIncomeChecks([sueldo()], received, now, cycle).length, 0)
  // El día antes del cobro no pregunta nada.
  const before = new Date(2025, 10, 27, 10)
  assert.equal(pendingIncomeChecks([sueldo()], received, before, getCycleInfo(before, { paydays: [14, 28] })).length, 1, 'el del 14 sin confirmar sí')
})

// ---------- Plan del ciclo

const DATA = {
  incomes: [sueldo()],
  subscriptions: [{ id: 'nf', name: 'Netflix', platform: 'netflix', amount: 650, day_of_month: 2, category_id: 'suscripciones' }],
  fixedPayments: [{ id: 'luz', name: 'Luz', category_id: '3', day_of_month: 5, estimate: 1500 }],
  debts: [
    { id: 'pr', kind: 'loan', name: 'Préstamo', balance: 180000, min_payment: 7750, due_date: 10 },
    { id: 'old', name: 'Sin día de pago', balance: 1000, min_payment: 100 },
  ],
  notes: [],
  transactions: [],
}

test('el próximo ciclo (28 nov al 13 dic) muestra cobro, comprometido y lo que queda', () => {
  const now = new Date(2025, 10, 27, 15)
  const money = summarizeMoney({ now, settings: SETTINGS, ...DATA })
  const { next } = money
  assert.equal(next.cycle.label, '28 nov al 13 dic')
  assert.deepEqual(next.incomeLines.map((l) => `${l.key} ${l.amount} ${l.status}`), ['2025-11-28 22980.1 expected'])
  assert.deepEqual(next.commitments.map((c) => `${c.dateKey} ${c.name} ${c.amount}`), [
    '2025-12-02 Netflix 650', '2025-12-05 Luz 1500', '2025-12-10 Préstamo 7750',
  ])
  assert.equal(next.committedTotal, 9900)
  assert.equal(Math.round(next.spendable * 100) / 100, 13080.1)
  assert.equal(Math.round(next.perDay), 818)
})

test('un pago planeado con monto entra al plan; un cambio puntual del cobro también', () => {
  const now = new Date(2025, 10, 27, 15)
  const planned = { id: 'p', text: 'Pagar alquiler', amount: 12000, due_at: new Date(2025, 10, 30, 9).toISOString(), done: false, deleted_at: null }
  const money = summarizeMoney({ now, settings: SETTINGS, ...DATA, notes: [planned], incomes: [sueldo({ '2025-11-28': 20000 })] })
  assert.ok(money.next.commitments.some((c) => c.kind === 'planned' && c.amount === 12000))
  assert.equal(money.next.incomeLines[0].amount, 20000)
})

test('en el ciclo actual, lo pagado cuenta como gasto y lo pendiente se reserva', () => {
  const now = new Date(2025, 11, 6, 12) // ciclo 28 nov - 13 dic
  const transactions = [
    { id: 'in', type: 'income', income_id: 'sueldo', occurrence: '2025-11-28', amount: 22980.1, date: '2025-11-28', category_id: '5' },
    { id: 'nf', type: 'expense', amount: 650, date: '2025-12-02', note: 'Suscripción: Netflix', subscription_id: 'nf', category_id: 'suscripciones' },
    { id: 'lz', type: 'expense', amount: 1720, date: '2025-12-05', note: 'Luz', fixed_id: 'luz', occurrence: '2025-12-05', category_id: '3' },
    { id: 'g', type: 'expense', amount: 2000, date: '2025-12-03', note: 'Super', category_id: 'super' },
  ]
  const money = summarizeMoney({ now, settings: SETTINGS, ...DATA, transactions })
  const { current } = money
  assert.equal(current.incomeTotal, 22980.1)
  assert.deepEqual(current.commitments.map((c) => `${c.name} ${c.amount} ${c.paid ? 'pagado' : 'pendiente'}`), [
    'Netflix 650 pagado', 'Luz 1720 pagado', 'Préstamo 7750 pendiente',
  ])
  assert.equal(current.pendingCommitted, 7750)
  // disponible = cobro - gastado - pendiente = 22980.10 - 4370 - 7750
  assert.equal(Math.round(current.bar.available * 100) / 100, 10860.1)
})

test('un pago fijo adelantado no se descuenta dos veces del próximo ciclo', () => {
  const now = new Date(2025, 10, 27, 15)
  // La luz del 5 de diciembre se pagó el 27 de noviembre (ciclo anterior).
  const early = [{ id: 'e', type: 'expense', amount: 1720, date: '2025-11-27', fixed_id: 'luz', occurrence: '2025-12-05', category_id: '3' }]
  const money = summarizeMoney({ now, settings: SETTINGS, ...DATA, transactions: early })
  const luz = money.next.commitments.find((c) => c.kind === 'fixed')
  assert.equal(luz.paid, true)
  assert.equal(luz.paidEarly, true)
  assert.equal(money.next.committedTotal, 650 + 7750)
  // En el ciclo actual sí cuenta como gasto.
  assert.equal(money.current.bar.spent, 1720)
})

test('una cuota pagada desde Deudas cuenta como pagada en su ciclo', () => {
  const cycle = getCycleInfo(new Date(2025, 11, 12), { paydays: [14, 28] })
  const paid = [{ id: 'x', type: 'expense', amount: 7750, date: '2025-12-09', debt_id: 'pr', category_id: 'prestamos' }]
  const plan = buildPlan({ cycle, now: new Date(2025, 11, 12), ...DATA, transactions: paid })
  assert.equal(plan.commitments.find((c) => c.kind === 'debt').paid, true)
})

test('sin ingresos fijos funciona con el monto manual de siempre', () => {
  const now = new Date(2025, 0, 10)
  const money = summarizeMoney({ now, settings: SETTINGS, budget: 15000, transactions: [] })
  assert.equal(money.mode, 'manual')
  assert.equal(money.current.cycle.label, '1-15 ene')
  assert.equal(money.current.bar.available, 15000)
  assert.equal(summarizeMoney({ now, settings: SETTINGS }).mode, 'none')
})

test('el estimado de un pago fijo es lo último que se pagó', () => {
  const fixed = DATA.fixedPayments[0]
  assert.equal(fixedEstimate(fixed, []), 1500)
  assert.equal(fixedEstimate(fixed, [
    { type: 'expense', fixed_id: 'luz', amount: 1720, date: '2025-11-05' },
    { type: 'expense', note: 'luz', amount: 1600, date: '2025-10-05' },
  ]), 1720)
})

// ---------- Recordatorios de pagos fijos y cuotas

test('pagos fijos y cuotas crean su recordatorio 7 días antes, una sola vez', () => {
  const now = new Date(2025, 10, 28, 8)
  const created = recurringNotesToCreate({ ...DATA, now, reminderHour: 8 })
  assert.deepEqual(created.map((n) => `${n.text} ${n.occurrence} ${n.amount}`), ['Pagar luz 2025-12-05 1500'])
  const luz = created[0]
  assert.equal(luz.fixed_id, 'luz')
  assert.equal(luz.category_id, '3')
  assert.equal(new Date(luz.due_at).getHours(), 8)
  assert.equal(recurringNotesToCreate({ ...DATA, notes: created, now }).length, 0)
  // Aunque el usuario la borre, no vuelve a aparecer.
  assert.equal(recurringNotesToCreate({ ...DATA, notes: [{ ...luz, deleted_at: 'x' }], now }).length, 0)

  const later = new Date(2025, 11, 4, 8)
  const loan = recurringNotesToCreate({ ...DATA, notes: created, now: later })
  assert.deepEqual(loan.map((n) => `${n.text} ${n.occurrence} ${n.amount} ${n.category_id}`), ['Pagar Préstamo 2025-12-10 7750 prestamos'])
})

test('el recordatorio de un pago fijo sugiere el monto al pagarlo', () => {
  const suggestion = paymentSuggestion('Pagar luz', [{ type: 'expense', note: 'Luz', amount: 1720, category_id: '3', date: '2025-11-05' }])
  assert.deepEqual(suggestion, { note: 'Luz', amount: 1720, categoryId: '3' })
})

// ---------- Plataformas y categorías nuevas

test('plataformas: por id, por nombre (suscripciones viejas) y con su categoría', () => {
  assert.equal(platformOf({ platform: 'netflix' }).name, 'Netflix')
  assert.equal(platformOf({ name: 'netflix familiar' }).id, 'netflix')
  assert.equal(platformOf({ name: 'Smart Fit' }).id, 'smartfit')
  assert.equal(platformOf({ name: 'Mi club de libros' }), null)
  assert.ok(platformIcon({ platform: 'spotify' }).path.startsWith('M'))
  assert.deepEqual(platformIcon({ platform: 'smartfit' }), { initials: 'SF' })
  assert.deepEqual(platformIcon({ name: 'club de libros' }), { initials: 'C' })
  assert.equal(platformCategory('smartfit'), 'gym')
  assert.equal(platformCategory('netflix'), 'suscripciones')
})

test('categorías nuevas: Gym, Pedidos, Préstamos, Uber y Suplementos', () => {
  assert.equal(guessCategory('smartfit'), 'gym')
  assert.equal(guessCategory('gimnasio'), 'gym')
  assert.equal(guessCategory('pedidosya'), 'pedidos')
  assert.equal(guessCategory('uber eats'), 'pedidos')
  assert.equal(guessCategory('uber al trabajo'), 'uber')
  assert.equal(guessCategory('didi'), 'uber')
  assert.equal(guessCategory('proteína'), 'suplementos')
  assert.equal(guessCategory('cuota del préstamo'), 'prestamos')
  assert.equal(guessCategory('gasolina'), '2')
  assert.equal(parseExpense('gasté 380 en uber', new Date(2025, 0, 1)).categoryId, 'uber')
})

test('tarea de pago con monto: "Pagar alquiler 12,000"', () => {
  assert.deepEqual(extractPlannedAmount('Pagar alquiler 12,000'), { title: 'Pagar alquiler', amount: 12000 })
  assert.deepEqual(extractPlannedAmount('Pagar seguro RD$ 3,200'), { title: 'Pagar seguro', amount: 3200 })
  assert.equal(extractPlannedAmount('Pagar luz'), null)
  assert.equal(extractPlannedAmount('Comprar 3 manzanas'), null)
  assert.equal(extractPlannedAmount('Pagar 2 cosas'), null)
})
