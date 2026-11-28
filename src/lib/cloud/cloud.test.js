import test from 'node:test'
import assert from 'node:assert/strict'
import { metaItems, metaPatch, SHARED_KEYS } from './meta.js'
import { friendlyError, isNetworkError } from './errors.js'
import { urlBase64ToUint8Array, subscriptionRow } from './push.js'
import { createNote } from '../notes.js'
import { recurringNotesToCreate } from '../recurring.js'

const DEFAULTS = { budgetCycle: 'biweekly', payday: 1, pinnedCategories: ['1', '2'], reminderHour: 9, hideAmounts: true }

test('un dispositivo nuevo, con valores de fábrica, no manda nada que pise la nube', () => {
  assert.deepEqual(metaItems({ budget: 0, settings: { ...DEFAULTS }, defaults: DEFAULTS }), [])
})

test('lo que el usuario cambió viaja con su fecha; lo personal de cada dispositivo no', () => {
  const settings = { ...DEFAULTS, hideAmounts: false, payday: 25, budgetUpdatedAt: '2030-06-01T10:00:00.000Z', sharedUpdatedAt: '2030-06-02T10:00:00.000Z' }
  const items = metaItems({ budget: 15000, settings, defaults: DEFAULTS })
  const budget = items.find((i) => i.id === 'budget')
  const shared = items.find((i) => i.id === 'settings')
  assert.deepEqual(budget, { id: 'budget', value: 15000, updated_at: '2030-06-01T10:00:00.000Z' })
  assert.equal(shared.payday, 25)
  assert.equal(shared.updated_at, '2030-06-02T10:00:00.000Z')
  assert.deepEqual(Object.keys(shared).sort(), ['id', 'updated_at', ...SHARED_KEYS].sort())
  assert.equal('hideAmounts' in shared, false)
})

test('datos de antes de la nube viajan con fecha antigua: cualquier cambio real les gana', () => {
  const items = metaItems({ budget: 15000, settings: { ...DEFAULTS, payday: 25 }, defaults: DEFAULTS })
  assert.ok(items.every((i) => i.updated_at.startsWith('2000-')))
})

test('lo que llega de la nube se aplica con su fecha original', () => {
  const patch = metaPatch([
    { id: 'budget', value: 30000, updated_at: '2030-06-05T00:00:00.000Z' },
    { id: 'settings', budgetCycle: 'monthly', payday: 28, pinnedCategories: ['super'], reminderHour: 8, updated_at: '2030-06-06T00:00:00.000Z' },
  ])
  assert.equal(patch.budget, 30000)
  assert.equal(patch.settings.budgetUpdatedAt, '2030-06-05T00:00:00.000Z')
  assert.equal(patch.settings.payday, 28)
  assert.equal(patch.settings.sharedUpdatedAt, '2030-06-06T00:00:00.000Z')
  assert.deepEqual(metaPatch([{ id: 'budget', value: 'basura', updated_at: 'x' }]), { settings: {} })
})

test('mensajes de error en español y sin tecnicismos', () => {
  assert.match(friendlyError({ message: 'Token has expired or is invalid' }), /código no es válido/)
  assert.match(friendlyError({ code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' }), /muchos códigos/)
  assert.match(friendlyError({ message: 'Signups not allowed for otp' }), /registros nuevos están cerrados/)
  assert.match(friendlyError(new TypeError('Failed to fetch')), /Sin conexión/)
  assert.match(friendlyError({ message: 'algo raro' }), /No se pudo completar/)
  assert.equal(isNetworkError(new TypeError('Failed to fetch')), true)
  assert.equal(isNetworkError({ message: 'permission denied' }), false)
})

test('la clave pública de avisos se convierte a bytes', () => {
  // "hola" en base64url sin relleno
  assert.deepEqual([...urlBase64ToUint8Array('aG9sYQ')], [104, 111, 108, 97])
  assert.deepEqual([...urlBase64ToUint8Array('-_8')], [251, 255])
})

test('datos de la suscripción para avisos: completos o error', () => {
  const sub = { toJSON: () => ({ endpoint: 'https://push.example/abc', keys: { p256dh: 'P', auth: 'A' } }) }
  assert.deepEqual(subscriptionRow(sub, 'iPhone'), { endpoint: 'https://push.example/abc', p256dh: 'P', auth: 'A', device: 'iPhone' })
  assert.throws(() => subscriptionRow({ toJSON: () => ({ endpoint: 'x', keys: {} }) }), /incompleta/)
})

test('los recordatorios automáticos tienen el mismo id en el iPhone y en la PC', () => {
  const data = {
    fixedPayments: [{ id: 'luz', name: 'Luz', day_of_month: 5, category_id: '3', estimate: 1500 }],
    debts: [],
    transactions: [],
    notes: [],
    reminderHour: 9,
  }
  const pc = recurringNotesToCreate({ ...data, now: new Date(2030, 10, 30, 8, 0) })
  const phone = recurringNotesToCreate({ ...data, now: new Date(2030, 10, 30, 21, 30) })
  assert.equal(pc.length, 1)
  assert.equal(pc[0].id, phone[0].id)
  assert.equal(pc[0].created_at, phone[0].created_at)
  assert.deepEqual(pc[0], phone[0])
  // La fecha de creación es la del día del pago, a medianoche UTC (y es una fecha válida).
  assert.equal(pc[0].id, 'rec-fixed_id-luz-2030-12-05')
  assert.equal(pc[0].occurrence, '2030-12-05')
  assert.equal(pc[0].created_at, '2030-12-05T00:00:00.000Z')
  assert.equal(pc[0].updated_at, '2030-12-05T00:00:00.000Z')
  assert.ok(Number.isFinite(Date.parse(pc[0].created_at)))
})

test('una nota normal sigue teniendo un id propio', () => {
  const a = createNote({ text: 'a' })
  const b = createNote({ text: 'a' })
  assert.notEqual(a.id, b.id)
  assert.equal(createNote({ id: 'fijo', text: 'a' }).id, 'fijo')
})
