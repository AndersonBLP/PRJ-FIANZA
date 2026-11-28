export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

export function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, date.getHours(), date.getMinutes())
}

export function isSameDay(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

// Fecha local en formato YYYY-MM-DD. toISOString() usa UTC y de noche
// (RD es UTC-4) devolvería el día siguiente.
export function localDateStr(date = new Date()) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const LOCALE = 'es-DO'

export function formatTime(date) {
  return date.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' })
}

function formatShortDate(date, now) {
  const opts = { day: 'numeric', month: 'short' }
  if (date.getFullYear() !== now.getFullYear()) opts.year = 'numeric'
  return date.toLocaleDateString(LOCALE, opts)
}

// Texto corto y amable para mostrar cuándo vence una nota.
// Las fechas pasadas se muestran como "Desde ayer" en lugar de "Vencida".
export function formatDueLabel(dueAt, hasTime, now = new Date()) {
  if (!dueAt) return ''
  const due = new Date(dueAt)
  const diffDays = Math.round((startOfDay(due) - startOfDay(now)) / 86_400_000)

  let day
  if (diffDays === 0) day = 'Hoy'
  else if (diffDays === 1) day = 'Mañana'
  else if (diffDays === -1) day = 'Desde ayer'
  else if (diffDays < -1) day = `Desde el ${formatShortDate(due, now)}`
  else if (diffDays < 7) {
    const name = due.toLocaleDateString(LOCALE, { weekday: 'long' })
    day = name.charAt(0).toUpperCase() + name.slice(1)
  } else day = formatShortDate(due, now)

  return hasTime ? `${day} · ${formatTime(due)}` : day
}

export function greeting(now = new Date()) {
  const h = now.getHours()
  if (h < 12) return 'Buenos días'
  if (h < 19) return 'Buenas tardes'
  return 'Buenas noches'
}

export function formatLongDate(now = new Date()) {
  const text = now.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })
  return text.charAt(0).toUpperCase() + text.slice(1)
}
