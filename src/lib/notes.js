import { v4 as uuidv4 } from 'uuid'
import { addDays, startOfDay } from './dates.js'

// Modelo de una nota (se guarda tal cual en IndexedDB y, en el paso 2, en Supabase):
// {
//   id, text,
//   due_at: ISO | null,   has_time: boolean,
//   done: boolean,        done_at: ISO | null,
//   notified_at: ISO | null,  // ya se disparó el aviso para el due_at actual
//   ack_at: ISO | null,       // el usuario ya vio el aviso en la app
//   created_at, updated_at, deleted_at  // deleted_at permite borrar sin perder el rastro
// }

// "extra" guarda datos opcionales de la nota: amount (pago planeado), category_id,
// fixed_id / debt_id + occurrence (recordatorios de pagos fijos y cuotas).
// id: solo para recordatorios automáticos, que deben tener el mismo id en todos los dispositivos.
export function createNote({ id, text, dueAt = null, hasTime = false, extra = {} }, now = new Date()) {
  const iso = now.toISOString()
  // Si el usuario escribe una fecha que ya pasó, no tiene sentido avisarle de inmediato.
  const alreadyPast = dueAt !== null && new Date(dueAt) <= now
  return {
    id: id ?? uuidv4(),
    text,
    due_at: dueAt,
    has_time: Boolean(hasTime),
    done: false,
    done_at: null,
    notified_at: alreadyPast ? iso : null,
    ack_at: alreadyPast ? iso : null,
    created_at: iso,
    updated_at: iso,
    deleted_at: null,
    ...extra,
  }
}

const byDue = (a, b) => new Date(a.due_at) - new Date(b.due_at)

export function groupNotes(notes, now = new Date(), { doneLimit = 15 } = {}) {
  const tomorrow = addDays(startOfDay(now), 1)
  const live = notes.filter((n) => !n.deleted_at)
  const open = live.filter((n) => !n.done)

  return {
    today: open.filter((n) => n.due_at && new Date(n.due_at) < tomorrow).sort(byDue),
    upcoming: open.filter((n) => n.due_at && new Date(n.due_at) >= tomorrow).sort(byDue),
    loose: open.filter((n) => !n.due_at).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)),
    done: live
      .filter((n) => n.done)
      .sort((a, b) => new Date(b.done_at ?? 0) - new Date(a.done_at ?? 0))
      .slice(0, doneLimit),
  }
}

export const DONE_KEEP_DAYS = 7
const TOMBSTONE_KEEP_DAYS = 30

// Las tareas hechas hace más de 7 días se despejan solas. Se marcan como borradas
// (deleted_at) en lugar de quitarlas, para que la sincronización futura no las reviva;
// las marcas de más de 30 días sí se eliminan del todo.
export function expireNotes(notes, now = new Date()) {
  const doneLimit = now.getTime() - DONE_KEEP_DAYS * 86_400_000
  const tombLimit = now.getTime() - TOMBSTONE_KEEP_DAYS * 86_400_000
  const iso = now.toISOString()
  let changed = false
  const result = []

  for (const note of notes) {
    if (note.deleted_at) {
      if (new Date(note.deleted_at).getTime() < tombLimit) {
        changed = true
        continue
      }
    } else if (note.done && note.done_at && new Date(note.done_at).getTime() < doneLimit) {
      result.push({ ...note, deleted_at: iso, updated_at: iso })
      changed = true
      continue
    }
    result.push(note)
  }
  return { notes: changed ? result : notes, changed }
}

// Notas cuya hora llegó y todavía no se disparó el aviso.
export function dueReminders(notes, now = new Date()) {
  return notes
    .filter((n) => !n.deleted_at && !n.done && n.due_at && !n.notified_at && new Date(n.due_at) <= now)
    .sort(byDue)
}

// Avisos ya disparados que el usuario todavía no atendió dentro de la app.
export function pendingAlerts(notes) {
  return notes
    .filter((n) => !n.deleted_at && !n.done && n.due_at && n.notified_at && !n.ack_at)
    .sort(byDue)
}

// 'hour' = en 1 hora, 'tomorrow' = mañana a la hora habitual, 'clear' = quitar la fecha.
export function snoozedFields(kind, now = new Date(), defaultHour = 9) {
  if (kind === 'hour') {
    return { due_at: new Date(now.getTime() + 3_600_000).toISOString(), has_time: true, notified_at: null, ack_at: null }
  }
  if (kind === 'tomorrow') {
    const t = addDays(startOfDay(now), 1)
    const due = new Date(t.getFullYear(), t.getMonth(), t.getDate(), defaultHour, 0)
    return { due_at: due.toISOString(), has_time: false, notified_at: null, ack_at: null }
  }
  if (kind === 'clear') {
    return { due_at: null, has_time: false, notified_at: null, ack_at: null }
  }
  throw new Error(`Opción de posponer desconocida: ${kind}`)
}

const OPENERS_TODAY = [
  'Hola, solo te recuerdo suavemente que hoy toca:',
  'Con calma, hoy te toca:',
]
const OPENERS_ANY = [
  'Un pequeño recordatorio, sin prisa:',
  'Cuando puedas, no quería que se te pasara:',
  'Un toquecito amable:',
]

function hashString(text) {
  let hash = 0
  for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0
  return hash
}

// Mensaje del aviso, siempre en tono suave. Elegir según el id mantiene el mismo
// texto si la notificación se muestra dos veces.
export function gentleMessage(note, now = new Date()) {
  const dueToday = note.due_at && startOfDay(new Date(note.due_at)).getTime() === startOfDay(now).getTime()
  const pool = dueToday ? OPENERS_TODAY : OPENERS_ANY
  const opener = pool[hashString(note.id) % pool.length]
  return { title: 'Un recordatorio amable', body: `${opener} ${note.text}` }
}

// Cobros recurrentes que vienen en los próximos días (los ya cobrados este mes no cuentan).
export function upcomingCharges(subscriptions, now = new Date(), withinDays = 10) {
  const today = startOfDay(now)
  const monthKey = `${now.getFullYear()}-${now.getMonth() + 1}`
  const limit = addDays(today, withinDays)

  return subscriptions
    .map((sub) => {
      const day = Number(sub.day_of_month)
      const processed = sub.last_processed === monthKey
      const thisMonth = new Date(now.getFullYear(), now.getMonth(), day)
      const next = !processed && thisMonth >= today ? thisMonth : new Date(now.getFullYear(), now.getMonth() + 1, day)
      return { id: sub.id, name: sub.name, amount: Number(sub.amount), date: next }
    })
    .filter((item) => item.date > today && item.date <= limit)
    .sort((a, b) => a.date - b.date)
}
