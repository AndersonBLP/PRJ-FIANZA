import test from 'node:test'
import assert from 'node:assert/strict'
import { parseExpense, paymentSuggestion } from './parseExpense.js'
import { guessCategory } from './categories.js'

const NOW = new Date(2025, 0, 13, 10, 0)
const parse = (text) => parseExpense(text, NOW)

test('gasto con verbo en pasado', () => {
  assert.deepEqual(parse('gasté 450 en almuerzo'), {
    type: 'expense', amount: 450, categoryId: '1', note: 'Almuerzo', date: '2025-01-13',
  })
})

test('monto con coma de miles y decimales', () => {
  assert.equal(parse('Pagué la luz 1,500').amount, 1500)
  assert.equal(parse('pagué 1,250.50 de internet').amount, 1250.5)
})

test('"mil" y "k"', () => {
  assert.equal(parse('gasté 2 mil en gasolina').amount, 2000)
  assert.equal(parse('compré 3k de super').amount, 3000)
})

test('la categoría se adivina por palabras clave', () => {
  assert.equal(parse('Pagué la luz 1,500').categoryId, '3')
  assert.equal(parse('gasté 300 en uber').categoryId, 'uber')
  assert.equal(parse('gasté 300 en taxi').categoryId, '2')
  assert.equal(parse('compré 800 en el colmado').categoryId, 'super')
  assert.equal(parse('pagué 650 de netflix').categoryId, 'suscripciones')
  assert.equal(parse('gasté 1200 en la farmacia').categoryId, 'salud')
  assert.equal(parse('gasté 500 en algo raro').categoryId, 'otros')
})

test('la nota queda limpia', () => {
  assert.equal(parse('Pagué la luz 1,500').note, 'Luz')
  assert.equal(parse('compré 800 en el colmado').note, 'Colmado')
  assert.equal(parse('gasté 450 pesos en almuerzo').note, 'Almuerzo')
})

test('con "RD$" o "$" no hace falta el verbo', () => {
  assert.deepEqual(parse('$300 taxi'), { type: 'expense', amount: 300, categoryId: '2', note: 'Taxi', date: '2025-01-13' })
  assert.equal(parse('RD$ 1,000 gasolina').amount, 1000)
})

test('ayer y anteayer cambian la fecha', () => {
  assert.equal(parse('gasté 300 ayer en taxi').date, '2025-01-12')
  assert.equal(parse('gasté 300 ayer en taxi').note, 'Taxi')
  assert.equal(parse('pagué 900 antier de cable').date, '2025-01-11')
})

test('ingresos', () => {
  assert.deepEqual(parse('me pagaron la quincena 15 mil'), {
    type: 'income', amount: 15000, categoryId: '5', note: 'Quincena', date: '2025-01-13',
  })
  assert.equal(parse('cobré 5000 de un trabajo').categoryId, 'extra')
})

test('frases que deben seguir siendo notas', () => {
  assert.equal(parse('Comprar 3 manzanas'), null)
  assert.equal(parse('Pagar luz el 15'), null)
  assert.equal(parse('Revisar correo mañana a las 9am'), null)
  assert.equal(parse('compré pan'), null)
  assert.equal(parse(''), null)
})

test('un número que es un día no se toma como monto', () => {
  const result = parse('pagué el 15 la luz 1,500')
  assert.equal(result.amount, 1500)
})

test('sugerencia de pago: usa el monto y la categoría de la última vez', () => {
  const history = [
    { type: 'expense', note: 'Luz', amount: 1400, category_id: '3', date: '2024-12-14', created_at: '2024-12-14T10:00:00Z' },
    { type: 'expense', note: 'luz', amount: 1550, category_id: '3', date: '2025-01-02', created_at: '2025-01-02T10:00:00Z' },
    { type: 'expense', note: 'Agua', amount: 400, category_id: '3', date: '2025-01-03', created_at: '2025-01-03T10:00:00Z' },
  ]
  assert.deepEqual(paymentSuggestion('Pagar la luz', history), { note: 'Luz', amount: 1550, categoryId: '3' })
})

test('sugerencia de pago sin historial adivina la categoría', () => {
  assert.deepEqual(paymentSuggestion('Pagar internet'), { note: 'Internet', amount: null, categoryId: '3' })
  assert.deepEqual(paymentSuggestion('Pago del alquiler'), { note: 'Alquiler', amount: null, categoryId: 'casa' })
  assert.equal(paymentSuggestion('Abonar a Juan').categoryId, 'otros')
})

test('una tarea que no es un pago no sugiere nada', () => {
  assert.equal(paymentSuggestion('Llamar a mamá'), null)
  assert.equal(paymentSuggestion('Revisar correo'), null)
})

test('guessCategory respeta el tipo', () => {
  assert.equal(guessCategory('quincena', 'expense'), null)
  assert.equal(guessCategory('quincena', 'income'), '5')
})
