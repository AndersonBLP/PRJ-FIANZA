import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCapture } from './parseCapture.js'

// Lunes 13 de enero de 2025, 10:00 (hora local)
const NOW = new Date(2025, 0, 13, 10, 0)

function parse(text, now = NOW) {
  const result = parseCapture(text, now)
  const due = result.dueAt ? new Date(result.dueAt) : null
  return {
    title: result.title,
    hasTime: result.hasTime,
    due: due && [due.getFullYear(), due.getMonth() + 1, due.getDate(), due.getHours(), due.getMinutes()],
  }
}

test('nota sin fecha queda suelta y conserva el texto', () => {
  assert.deepEqual(parse('Llamar a mamá'), { title: 'Llamar a mamá', hasTime: false, due: null })
  assert.deepEqual(parse('Comprar 3 manzanas'), { title: 'Comprar 3 manzanas', hasTime: false, due: null })
})

test('"mañana a las 9am"', () => {
  assert.deepEqual(parse('Revisar correo mañana a las 9am'), {
    title: 'Revisar correo', hasTime: true, due: [2025, 1, 14, 9, 0],
  })
})

test('"el 15" toma el próximo día 15 con la hora por defecto', () => {
  assert.deepEqual(parse('Pagar luz el 15'), { title: 'Pagar luz', hasTime: false, due: [2025, 1, 15, 9, 0] })
})

test('"el 10" ya pasado salta al mes siguiente', () => {
  assert.deepEqual(parse('Pagar internet el 10'), { title: 'Pagar internet', hasTime: false, due: [2025, 2, 10, 9, 0] })
})

test('el día 13 es hoy', () => {
  assert.deepEqual(parse('Entregar informe el 13').due, [2025, 1, 13, 9, 0])
})

test('día 31 en un mes corto se ajusta al último día', () => {
  const result = parse('Cerrar caja el 31', new Date(2025, 1, 5, 10, 0))
  assert.deepEqual(result.due, [2025, 2, 28, 9, 0])
})

test('fecha con mes escrito', () => {
  assert.deepEqual(parse('Cumpleaños de Ana el 3 de marzo'), {
    title: 'Cumpleaños de Ana', hasTime: false, due: [2025, 3, 3, 9, 0],
  })
  assert.deepEqual(parse('Renovar seguro 5 de enero').due, [2026, 1, 5, 9, 0])
})

test('fecha con barra día/mes', () => {
  assert.deepEqual(parse('Dentista 20/02 a las 4pm'), { title: 'Dentista', hasTime: true, due: [2025, 2, 20, 16, 0] })
})

test('días de la semana', () => {
  assert.deepEqual(parse('Ir al gym el miércoles 6pm'), { title: 'Ir al gym', hasTime: true, due: [2025, 1, 15, 18, 0] })
  // Hoy es lunes: "lunes" significa el próximo.
  assert.deepEqual(parse('Reunión el lunes').due, [2025, 1, 20, 9, 0])
  assert.deepEqual(parse('Sábado: mercado').due, [2025, 1, 18, 9, 0])
})

test('pasado mañana y próxima semana', () => {
  assert.deepEqual(parse('Llamar al banco pasado mañana').due, [2025, 1, 15, 9, 0])
  assert.deepEqual(parse('Revisar presupuesto la próxima semana').due, [2025, 1, 20, 9, 0])
})

test('relativos: minutos, horas y días', () => {
  assert.deepEqual(parse('Sacar la pizza en 30 minutos'), { title: 'Sacar la pizza', hasTime: true, due: [2025, 1, 13, 10, 30] })
  assert.deepEqual(parse('Llamar en 2 horas').due, [2025, 1, 13, 12, 0])
  assert.deepEqual(parse('Descansar en media hora').due, [2025, 1, 13, 10, 30])
  assert.deepEqual(parse('Revisar factura en 3 días').due, [2025, 1, 16, 9, 0])
})

test('solo hora: hoy si falta, mañana si ya pasó', () => {
  assert.deepEqual(parse('Tomar pastilla a las 8pm').due, [2025, 1, 13, 20, 0])
  assert.deepEqual(parse('Estirar 9:30am').due, [2025, 1, 14, 9, 30])
})

test('sin am/pm: 1 a 6 es tarde, 7 a 11 es mañana', () => {
  assert.deepEqual(parse('Llamar al banco hoy a las 3').due, [2025, 1, 13, 15, 0])
  assert.deepEqual(parse('Desayuno mañana a las 8').due, [2025, 1, 14, 8, 0])
})

test('"a las 8" dicho a las 7pm es esta noche', () => {
  const result = parse('Cena con Ana hoy a las 8', new Date(2025, 0, 13, 19, 0))
  assert.deepEqual(result.due, [2025, 1, 13, 20, 0])
})

test('franjas del día', () => {
  assert.deepEqual(parse('Revisar correo esta noche').due, [2025, 1, 13, 21, 0])
  assert.deepEqual(parse('Clase mañana a las 9 de la noche').due, [2025, 1, 14, 21, 0])
  assert.deepEqual(parse('Pagar tarjeta mañana por la tarde').due, [2025, 1, 14, 16, 0])
  assert.deepEqual(parse('Almuerzo con Pedro al mediodía').due, [2025, 1, 13, 12, 0])
})

test('fin de mes', () => {
  assert.deepEqual(parse('Pagar alquiler a fin de mes'), { title: 'Pagar alquiler', hasTime: false, due: [2025, 1, 31, 9, 0] })
})

test('"recuérdame" al inicio se descarta del título', () => {
  assert.deepEqual(parse('Recuérdame llamar al doctor mañana a las 10am'), {
    title: 'llamar al doctor', hasTime: true, due: [2025, 1, 14, 10, 0],
  })
})

test('si solo hay fecha, el título no queda vacío', () => {
  assert.equal(parse('mañana a las 9').title, 'mañana a las 9')
})

test('texto vacío', () => {
  assert.deepEqual(parse('   '), { title: '', hasTime: false, due: null })
})

test('hora por defecto configurable', () => {
  const result = parseCapture('Pagar luz el 15', NOW, { defaultHour: 8 })
  assert.equal(new Date(result.dueAt).getHours(), 8)
})
