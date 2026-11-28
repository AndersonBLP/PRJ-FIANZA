import test from 'node:test'
import assert from 'node:assert/strict'
import { buildScenario, reminderNote, SCENARIOS } from './scenarios.js'
import { dueReminders, groupNotes } from './notes.js'
import { summarizeMoney } from './plan.js'
import { pendingIncomeChecks } from './incomes.js'
import { DEFAULT_SETTINGS_FOR_TESTS } from './testSettings.js'

// Se prueba en varios días del mes: justo en el cobro, a mitad, el día antes del cobro y fin de mes.
const DAYS = [
  new Date(2025, 0, 1, 10), new Date(2025, 0, 8, 10), new Date(2025, 0, 14, 7), new Date(2025, 0, 27, 22),
  new Date(2025, 0, 28, 9), new Date(2025, 0, 31, 23, 30), new Date(2025, 1, 27, 12), new Date(2025, 10, 27, 15),
]

const EXPECTED_TONE = { calm: 'steady', tight: 'gentle', low: 'quiet' }

const summarize = (data, now) => summarizeMoney({ now, settings: DEFAULT_SETTINGS_FOR_TESTS, ...data })

test('cada escenario produce el tono esperado en cualquier día', () => {
  for (const now of DAYS) {
    for (const [kind, tone] of Object.entries(EXPECTED_TONE)) {
      const { data } = buildScenario(kind, now)
      const money = summarize(data, now)
      const where = `${kind}, ${now.toDateString()}`
      assert.equal(money.mode, 'auto', where)
      assert.equal(money.current.bar.tone.key, tone, where)
      assert.ok(money.current.bar.available >= 0, `no queda en negativo: ${where}`)
      const expenses = data.transactions.filter((t) => t.type === 'expense')
      assert.ok(expenses.every((t) => money.current.activeTransactions.includes(t)), `todos los gastos caen en el ciclo: ${where}`)
    }
  }
})

test('el ciclo del escenario va de cobro a cobro (14 y 28)', () => {
  const now = new Date(2025, 10, 27, 15)
  const money = summarize(buildScenario('calm', now).data, now)
  assert.equal(money.current.cycle.label, '14-27 nov')
  assert.equal(money.next.cycle.label, '28 nov al 13 dic')
  assert.equal(money.next.incomeLines.length, 1)
  assert.equal(money.next.incomeLines[0].amount, 23456.78)
})

test('el cobro del ciclo actual ya está confirmado; no aparece la tarjeta "¿Ya te llegó?"', () => {
  for (const now of DAYS) {
    const { data } = buildScenario('calm', now)
    const money = summarize(data, now)
    assert.equal(pendingIncomeChecks(data.incomes, data.transactions, now, money.current.cycle).length, 0, now.toDateString())
  }
})

test('los escenarios con datos llenan todas las secciones de Hoy', () => {
  const now = new Date(2025, 0, 8, 10)
  const { data } = buildScenario('calm', now)
  const groups = groupNotes(data.notes, now)
  assert.ok(groups.today.length >= 1)
  assert.ok(groups.upcoming.length >= 2)
  assert.equal(groups.loose.length, 2)
  assert.equal(groups.done.length, 1)
})

test('cargar un escenario no dispara avisos por sí solo', () => {
  for (const now of DAYS) {
    const { data } = buildScenario('calm', now)
    assert.equal(dueReminders(data.notes, now).length, 0)
  }
})

test('ninguna suscripción de ejemplo se cobra sola al abrir la app', () => {
  for (const now of DAYS) {
    const { data } = buildScenario('tight', now)
    const monthKey = `${now.getFullYear()}-${now.getMonth() + 1}`
    for (const sub of data.subscriptions) {
      const wouldCharge = sub.day_of_month <= now.getDate() && sub.last_processed !== monthKey
      assert.equal(wouldCharge, false, `${sub.name} el ${now.toDateString()}`)
    }
  }
})

test('primer uso deja todo vacío', () => {
  const { data, settings } = buildScenario('empty')
  assert.equal(data.budget, 0)
  assert.deepEqual([data.transactions, data.notes, data.debts, data.subscriptions, data.incomes, data.fixedPayments, data.saved], [[], [], [], [], [], [], []])
  assert.equal(buildScenario('calm').data.saved.length, 4)
  assert.equal(settings.nudgeDismissed, false)
})

test('escenario desconocido falla con un mensaje claro', () => {
  assert.throws(() => buildScenario('otro'), /desconocido/)
  assert.equal(SCENARIOS.length, 4)
})

test('recordatorio de prueba: ahora salta, en 1 minuto todavía no', () => {
  const now = new Date(2025, 0, 8, 10)
  assert.equal(dueReminders([reminderNote(now, 0)], now).length, 1)
  const soon = reminderNote(now, 60)
  assert.equal(dueReminders([soon], now).length, 0)
  assert.equal(dueReminders([soon], new Date(now.getTime() + 61_000)).length, 1)
})
