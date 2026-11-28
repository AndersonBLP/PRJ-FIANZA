import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getCycleInfo, cycleTransactions, computeBudget, computeBalance, convertBudget, cycleFromSettings, frequentEntries,
} from './budget.js'
import { localDateStr } from './dates.js'
import { mergeBackup, mergeById, parseBackup, buildBackup } from './backup.js'

const tx = (date, amount, type = 'expense') => ({ id: `${date}-${amount}-${type}`, date, amount, type, category_id: '1' })

test('ciclo: primera y segunda quincena', () => {
  const first = getCycleInfo(new Date(2025, 0, 10))
  assert.equal(localDateStr(first.start), '2025-01-01')
  assert.equal(localDateStr(first.end), '2025-01-15')
  assert.equal(first.daysInCycle, 15)
  assert.equal(first.daysRemaining, 5)
  assert.equal(first.name, 'quincena')

  const second = getCycleInfo(new Date(2025, 0, 20))
  assert.equal(localDateStr(second.start), '2025-01-16')
  assert.equal(second.daysInCycle, 16) // enero: 16 al 31
  assert.equal(second.daysRemaining, 11)

  assert.equal(getCycleInfo(new Date(2025, 0, 15)).daysRemaining, 1) // nunca menos de 1
})

test('solo cuentan los movimientos del ciclo actual', () => {
  const now = new Date(2025, 0, 10)
  const list = [tx('2025-01-03', 100), tx('2025-01-16', 999), tx('2024-01-03', 999), tx('2025-02-03', 999)]
  assert.deepEqual(cycleTransactions(list, now).map((t) => t.amount), [100])
})

test('disponible, límite diario y semana', () => {
  const now = new Date(2025, 0, 6) // 9 días restantes en el ciclo
  const result = computeBudget({
    budget: 15000,
    transactions: [tx('2025-01-02', 3000), tx('2025-01-03', 1500), tx('2025-01-04', 5000, 'income')],
    now,
  })
  assert.equal(result.spent, 4500)
  assert.equal(result.available, 10500)
  assert.equal(result.cycle.daysRemaining, 9)
  assert.equal(Math.round(result.dailyLimit), 1167)
  assert.equal(result.weekDays, 7)
  assert.equal(Math.round(result.weekAllowance), 8167)
  assert.equal(result.tone.key, 'steady')
})

test('con poco disponible el tono baja a calma, sin dinero negativo en la barra', () => {
  const now = new Date(2025, 0, 6)
  const gentle = computeBudget({ budget: 15000, transactions: [tx('2025-01-02', 11000)], now })
  assert.equal(gentle.tone.key, 'gentle')

  const over = computeBudget({ budget: 15000, transactions: [tx('2025-01-02', 16000)], now })
  assert.equal(over.available, -1000)
  assert.equal(over.dailyLimit, 0)
  assert.equal(over.weekRatio, 0)
  assert.equal(over.tone.key, 'quiet')
})

const monthly = (payday) => ({ type: 'monthly', payday })
const range = (info) => `${localDateStr(info.start)} → ${localDateStr(info.end)}`

test('mensual con día de cobro 25', () => {
  assert.equal(range(getCycleInfo(new Date(2025, 0, 28), monthly(25))), '2025-01-25 → 2025-02-24')
  assert.equal(range(getCycleInfo(new Date(2025, 0, 10), monthly(25))), '2024-12-25 → 2025-01-24')
  const onPayday = getCycleInfo(new Date(2025, 0, 25), monthly(25))
  assert.equal(localDateStr(onPayday.start), '2025-01-25')
  assert.equal(onPayday.daysInCycle, 31)
  assert.equal(onPayday.name, 'mes')
})

test('mensual con día 1 es el mes calendario', () => {
  const info = getCycleInfo(new Date(2025, 1, 10), monthly(1))
  assert.equal(range(info), '2025-02-01 → 2025-02-28')
  assert.equal(info.daysRemaining, 18)
})

test('día de cobro 30 o 31 en meses cortos usa el último día', () => {
  assert.equal(range(getCycleInfo(new Date(2025, 1, 10), monthly(30))), '2025-01-30 → 2025-02-27')
  assert.equal(range(getCycleInfo(new Date(2025, 1, 28), monthly(30))), '2025-02-28 → 2025-03-29')
  assert.equal(range(getCycleInfo(new Date(2025, 3, 30), monthly(31))), '2025-04-30 → 2025-05-30')
  assert.equal(range(getCycleInfo(new Date(2024, 11, 31), monthly(31))), '2024-12-31 → 2025-01-30')
})

test('el presupuesto mensual solo cuenta los movimientos de su ciclo', () => {
  const now = new Date(2025, 0, 28)
  const list = [tx('2025-01-24', 999), tx('2025-01-25', 100), tx('2025-02-10', 200), tx('2025-02-25', 999)]
  assert.deepEqual(cycleTransactions(list, now, monthly(25)).map((t) => t.amount), [100, 200])
  assert.equal(computeBudget({ budget: 30000, transactions: list, now, cycle: monthly(25) }).spent, 300)
})

test('convertir el monto al cambiar de ciclo', () => {
  assert.equal(convertBudget(15000, 'biweekly', 'monthly'), 30000)
  assert.equal(convertBudget(30001, 'monthly', 'biweekly'), 15000.5)
  assert.equal(convertBudget(15000, 'biweekly', 'biweekly'), 15000)
  assert.equal(convertBudget(0, 'biweekly', 'monthly'), 0)
})

test('ajustes viejos sin ciclo siguen siendo quincenales', () => {
  assert.deepEqual(cycleFromSettings({}), { type: 'biweekly', payday: 1 })
  assert.deepEqual(cycleFromSettings({ budgetCycle: 'monthly', payday: 25 }), { type: 'monthly', payday: 25 })
})

test('Repetir: primero lo frecuente, luego lo reciente; sin deudas ni suscripciones', () => {
  const now = new Date(2025, 0, 20)
  const mk = (date, amount, category_id, note, created = `${date}T12:00:00Z`) => ({ id: `${date}${note}${amount}`, type: 'expense', date, amount, category_id, note, created_at: created })
  const list = [
    mk('2025-01-19', 280, '2', 'Uber'),
    mk('2025-01-18', 350, '1', 'Almuerzo'),
    mk('2025-01-15', 350, '1', 'almuerzo'),
    mk('2025-01-10', 350, '1', 'Almuerzo'),
    mk('2025-01-12', 1000, '2', 'Gasolina'),
    mk('2025-01-05', 1000, '2', 'Gasolina'),
    mk('2025-01-17', 2500, 'debt_payment', 'Pago a Tarjeta'),
    mk('2025-01-16', 650, '4', 'Suscripción: Netflix'),
    mk('2024-10-01', 999, 'otros', 'Viejo'),
    { ...mk('2025-01-19', 15000, '5', 'Salario'), type: 'income' },
  ]
  const result = frequentEntries(list, 'expense', now)
  assert.deepEqual(result.map((r) => `${r.note} ${r.amount} x${r.count}`), ['Almuerzo 350 x3', 'Gasolina 1000 x2', 'Uber 280 x1'])
  assert.deepEqual(frequentEntries(list, 'income', now).map((r) => r.note), ['Salario'])
})

test('el balance suma ingresos y resta gastos', () => {
  assert.equal(computeBalance([tx('2025-01-02', 100), tx('2025-01-03', 500, 'income')]), 400)
})

test('copia de seguridad: ida y vuelta', () => {
  const data = { transactions: [{ id: 't1' }], debts: [], subscriptions: [], notes: [{ id: 'n1', updated_at: '2025-01-01T00:00:00Z' }], budget: 15000, settings: {} }
  const parsed = parseBackup(JSON.stringify(buildBackup(data)))
  assert.deepEqual(parsed.transactions, [{ id: 't1' }])
  assert.equal(parsed.budget, 15000)
})

test('copia de seguridad: rechaza archivos ajenos o rotos', () => {
  assert.throws(() => parseBackup('no es json'), /JSON/)
  assert.throws(() => parseBackup('{"app":"otra"}'), /Fianza/)
  assert.throws(() => parseBackup(JSON.stringify({ app: 'fianza', version: 99, data: {} })), /más nueva/)
})

test('copia de seguridad: ignora registros sin id', () => {
  const parsed = parseBackup(JSON.stringify({ app: 'fianza', version: 1, data: { notes: [{ id: 'ok' }, { text: 'sin id' }, null] } }))
  assert.deepEqual(parsed.notes, [{ id: 'ok' }])
})

test('combinar copias: agrega lo nuevo y gana el updated_at más reciente', () => {
  const current = [{ id: 'a', text: 'viejo', updated_at: '2025-01-01T00:00:00Z' }, { id: 'b', text: 'mío', updated_at: '2025-01-05T00:00:00Z' }]
  const incoming = [
    { id: 'a', text: 'nuevo', updated_at: '2025-01-03T00:00:00Z' },
    { id: 'b', text: 'ajeno', updated_at: '2025-01-02T00:00:00Z' },
    { id: 'c', text: 'extra', updated_at: '2025-01-02T00:00:00Z' },
  ]
  const { items, added, updated } = mergeById(current, incoming)
  assert.equal(added, 1)
  assert.equal(updated, 1)
  assert.deepEqual(items.map((i) => i.text).sort(), ['extra', 'mío', 'nuevo'])
})

test('combinar copias no pisa el presupuesto ya configurado', () => {
  const current = { transactions: [], debts: [], subscriptions: [], notes: [], budget: 20000 }
  const incoming = { transactions: [{ id: 't' }], debts: [], subscriptions: [], notes: [], budget: 15000 }
  const { data, summary } = mergeBackup(current, incoming)
  assert.equal(data.budget, 20000)
  assert.equal(summary.added, 1)
})
