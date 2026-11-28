import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createNote, groupNotes, dueReminders, pendingAlerts, snoozedFields, gentleMessage, upcomingCharges, expireNotes,
} from './notes.js'
import { formatDueLabel } from './dates.js'

const NOW = new Date(2025, 0, 13, 10, 0)
const at = (d, h = 9, min = 0) => new Date(2025, 0, d, h, min).toISOString()

function note(overrides = {}) {
  return { ...createNote({ text: 'x' }, NOW), ...overrides }
}

test('una nota con fecha futura queda pendiente de aviso', () => {
  const n = createNote({ text: 'Pagar luz', dueAt: at(15), hasTime: false }, NOW)
  assert.equal(n.notified_at, null)
  assert.equal(n.ack_at, null)
  assert.equal(n.deleted_at, null)
})

test('una nota creada con fecha ya pasada no dispara aviso inmediato', () => {
  const n = createNote({ text: 'Hoy toca pagar', dueAt: at(13, 9), hasTime: false }, NOW)
  assert.ok(n.notified_at)
  assert.ok(n.ack_at)
  assert.equal(dueReminders([n], NOW).length, 0)
  assert.equal(pendingAlerts([n]).length, 0)
})

test('agrupa en hoy, próximos, sueltas y hechas', () => {
  const notes = [
    note({ id: 'a', due_at: at(13, 18) }),
    note({ id: 'b', due_at: at(12, 9) }),
    note({ id: 'c', due_at: at(14, 9) }),
    note({ id: 'd', due_at: at(30, 9) }),
    note({ id: 'e' }),
    note({ id: 'f', done: true, done_at: at(13, 8) }),
    note({ id: 'g', deleted_at: at(13, 8) }),
  ]
  const groups = groupNotes(notes, NOW)
  assert.deepEqual(groups.today.map((n) => n.id), ['b', 'a'])
  assert.deepEqual(groups.upcoming.map((n) => n.id), ['c', 'd'])
  assert.deepEqual(groups.loose.map((n) => n.id), ['e'])
  assert.deepEqual(groups.done.map((n) => n.id), ['f'])
})

test('dueReminders solo devuelve lo vencido, abierto y sin avisar', () => {
  const notes = [
    note({ id: 'vencida', due_at: at(13, 9) }),
    note({ id: 'futura', due_at: at(13, 18) }),
    note({ id: 'avisada', due_at: at(13, 8), notified_at: at(13, 8) }),
    note({ id: 'hecha', due_at: at(13, 8), done: true }),
    note({ id: 'borrada', due_at: at(13, 8), deleted_at: at(13, 9) }),
    note({ id: 'suelta' }),
  ]
  assert.deepEqual(dueReminders(notes, NOW).map((n) => n.id), ['vencida'])
})

test('pendingAlerts muestra avisos disparados que nadie atendió', () => {
  const notes = [
    note({ id: 'si', due_at: at(13, 9), notified_at: at(13, 9) }),
    note({ id: 'visto', due_at: at(13, 9), notified_at: at(13, 9), ack_at: at(13, 9, 5) }),
    note({ id: 'nuevo', due_at: at(13, 9) }),
  ]
  assert.deepEqual(pendingAlerts(notes).map((n) => n.id), ['si'])
})

test('posponer 1 hora reinicia el aviso', () => {
  const fields = snoozedFields('hour', NOW)
  assert.equal(new Date(fields.due_at).getTime(), NOW.getTime() + 3_600_000)
  assert.equal(fields.has_time, true)
  assert.equal(fields.notified_at, null)
  assert.equal(fields.ack_at, null)
})

test('posponer a mañana usa la hora habitual', () => {
  const due = new Date(snoozedFields('tomorrow', NOW, 8).due_at)
  assert.deepEqual([due.getDate(), due.getHours(), due.getMinutes()], [14, 8, 0])
  assert.throws(() => snoozedFields('otro', NOW))
})

test('quitar la fecha deja la nota suelta', () => {
  assert.equal(snoozedFields('clear', NOW).due_at, null)
})

test('el mensaje amable incluye el texto y es estable para la misma nota', () => {
  const n = note({ id: 'abc', text: 'Pagar la luz', due_at: at(13, 9) })
  const first = gentleMessage(n, NOW)
  assert.ok(first.body.endsWith('Pagar la luz'))
  assert.deepEqual(gentleMessage(n, NOW), first)
  assert.match(first.body, /hoy/i)
})

test('etiquetas de fecha amables', () => {
  assert.equal(formatDueLabel(at(13, 9), false, NOW), 'Hoy')
  assert.equal(formatDueLabel(at(14, 9), false, NOW), 'Mañana')
  assert.equal(formatDueLabel(at(12, 9), false, NOW), 'Desde ayer')
  assert.match(formatDueLabel(at(13, 15), true, NOW), /^Hoy · /)
  assert.equal(formatDueLabel(null, false, NOW), '')
})

test('próximos cobros: solo los de los siguientes días y aún no cobrados', () => {
  const subs = [
    { id: '1', name: 'Netflix', amount: 500, day_of_month: 15, last_processed: null },
    { id: '2', name: 'Gym', amount: 1000, day_of_month: 28, last_processed: null },
    { id: '3', name: 'Spotify', amount: 300, day_of_month: 5, last_processed: '2025-1' },
    { id: '4', name: 'Hoy', amount: 100, day_of_month: 13, last_processed: '2025-1' },
  ]
  const result = upcomingCharges(subs, NOW, 10)
  assert.deepEqual(result.map((c) => c.name), ['Netflix'])
  assert.equal(result[0].date.getDate(), 15)
})

test('las hechas hace más de 7 días se despejan; las recientes se quedan', () => {
  const now = new Date(2025, 0, 20, 10)
  const days = (n) => new Date(now.getTime() - n * 86_400_000).toISOString()
  const notes = [
    note({ id: 'vieja', done: true, done_at: days(8) }),
    note({ id: 'reciente', done: true, done_at: days(6) }),
    note({ id: 'abierta' }),
    note({ id: 'borrada-hace-poco', deleted_at: days(10) }),
    note({ id: 'borrada-hace-mucho', deleted_at: days(31) }),
  ]
  const { notes: result, changed } = expireNotes(notes, now)
  assert.equal(changed, true)
  const byId = Object.fromEntries(result.map((n) => [n.id, n]))
  assert.ok(byId.vieja.deleted_at, 'la vieja queda marcada como borrada')
  assert.equal(byId.reciente.deleted_at, null)
  assert.equal(byId.abierta.deleted_at, null)
  assert.ok(byId['borrada-hace-poco'])
  assert.equal(byId['borrada-hace-mucho'], undefined)
  assert.deepEqual(groupNotes(result, now).done.map((n) => n.id), ['reciente'])
})

test('sin nada que despejar devuelve la misma lista', () => {
  const notes = [note({ id: 'a' })]
  const result = expireNotes(notes, NOW)
  assert.equal(result.changed, false)
  assert.equal(result.notes, notes)
})
