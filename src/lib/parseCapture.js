import { addDays, isSameDay, startOfDay } from './dates.js'
import { normalize } from './text.js'

// Convierte una frase como "Revisar correo mañana a las 9am" en
// { title: 'Revisar correo', dueAt: '<ISO>', hasTime: true }.
// Sin dependencias: todo el reconocimiento de fechas está en este archivo.

const MONTHS = {
  enero: 0, febrero: 1, marzo: 2, abril: 3, mayo: 4, junio: 5, julio: 6, agosto: 7,
  septiembre: 8, setiembre: 8, octubre: 9, noviembre: 10, diciembre: 11,
}
const MONTH_NAMES = Object.keys(MONTHS).join('|')

const WEEKDAYS = { domingo: 0, lunes: 1, martes: 2, miercoles: 3, jueves: 4, viernes: 5, sabado: 6 }
const WEEKDAY_NAMES = Object.keys(WEEKDAYS).join('|')

// Hora por defecto cuando el usuario solo dice "por la tarde", "esta noche", etc.
const DAYPART_HOURS = { manana: 9, tarde: 16, noche: 21 }

const TIME_RE =
  /\b(?:a\s+las?\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?:\s+(?:de\s+la|en\s+la|por\s+la)\s+(manana|tarde|noche|madrugada))?(?![a-z\d:])/g

function readTime(match, outerPart) {
  const hasPrefix = /^a\s+las?\s+/.test(match[0])
  const minutes = match[2] !== undefined
  const meridiem = match[3] ? match[3][0] : null
  const part = match[4] ?? outerPart ?? null

  // Un número suelto ("el 15", "3 manzanas") no es una hora.
  if (!(hasPrefix || minutes || match[3] || match[4])) return null

  let hour = Number(match[1])
  const min = minutes ? Number(match[2]) : 0
  if (min > 59) return null

  if (meridiem) {
    if (hour < 1 || hour > 12) return null
    if (meridiem === 'p' && hour < 12) hour += 12
    if (meridiem === 'a' && hour === 12) hour = 0
    return { hour, min, ambiguous: false }
  }
  if (part && hour >= 1 && hour <= 12) {
    if (part === 'noche' && hour === 12) hour = 0
    else if ((part === 'tarde' || part === 'noche') && hour < 12) hour += 12
    return { hour, min, ambiguous: false }
  }
  if (hour > 23) return null

  // Sin am/pm: de 1 a 6 se entiende como la tarde ("a las 5"), de 7 a 11 como la mañana.
  if (hour >= 1 && hour <= 6) return { hour: hour + 12, min, ambiguous: false }
  return { hour, min, ambiguous: hour >= 7 && hour <= 11 }
}

function nextDayOfMonth(day, today) {
  const clampTo = (y, m) => Math.min(day, new Date(y, m + 1, 0).getDate())
  let y = today.getFullYear()
  let m = today.getMonth()
  let candidate = new Date(y, m, clampTo(y, m))
  if (candidate < today) {
    m += 1
    candidate = new Date(y, m, clampTo(y, m))
  }
  return candidate
}

function dateOrNull(y, m, d) {
  const date = new Date(y, m, d)
  return date.getFullYear() === y && date.getMonth() === m && date.getDate() === d ? date : null
}

function nextYearlyDate(month, day, today) {
  let date = dateOrNull(today.getFullYear(), month, day)
  if (date && date < today) date = dateOrNull(today.getFullYear() + 1, month, day)
  return date
}

function cleanTitle(text) {
  let title = text.replace(/\s+/g, ' ').trim()
  const trailing = /[\s,;:.\-–]+$|\s+(?:el|la|los|las|para|a|al|de|del|en|por|hoy|y)$/i
  const leading = /^[\s,;:.\-–]+|^(?:recuerdame|recuérdame|recordarme|acuerdame|acuérdame)\s+(?:que\s+|de\s+)?/i
  let previous
  do {
    previous = title
    title = title.replace(trailing, '').replace(leading, '').trim()
  } while (title !== previous)
  return title
}

export function parseCapture(input, now = new Date(), { defaultHour = 9 } = {}) {
  const raw = (input ?? '').trim()
  const plain = { title: raw, dueAt: null, hasTime: false }
  if (!raw) return plain

  const norm = normalize(raw)
  if (norm.length !== raw.length) return plain

  let work = norm
  const spans = []
  const blank = (start, length) => {
    spans.push([start, start + length])
    work = work.slice(0, start) + ' '.repeat(length) + work.slice(start + length)
  }
  const consume = (re, accept = () => true) => {
    const match = re.exec(work)
    if (!match || !accept(match)) return null
    blank(match.index, match[0].length)
    return match
  }

  const today = startOfDay(now)

  // 1) Franjas del día sueltas: "esta noche", "por la tarde".
  let part = null
  let dayFromPart = null
  const partMatch = consume(/\b(esta|por\s+la|en\s+la)\s+(manana|tarde|noche)\b/)
  if (partMatch) {
    part = partMatch[2]
    if (partMatch[1] === 'esta') dayFromPart = today
  }

  // 2) Hora explícita.
  let time = null
  for (const match of work.matchAll(TIME_RE)) {
    const parsed = readTime(match, part)
    if (!parsed) continue
    time = parsed
    blank(match.index, match[0].length)
    break
  }
  if (!time) {
    const noon = consume(/\b(?:al\s+)?mediodia\b/)
    if (noon) time = { hour: 12, min: 0, ambiguous: false }
  }

  // 3) Tiempo relativo: "en 2 horas", "en 3 días", "en media hora".
  let exact = null
  let date = dayFromPart
  const relative = consume(
    /\ben\s+(?:(\d+|un|una)\s+(minutos?|mins?|horas?|hrs?|hs?|dias?|semanas?|meses|mes)|media\s+hora)\b/,
  )
  if (relative) {
    const amount = relative[1] === 'un' || relative[1] === 'una' ? 1 : Number(relative[1] ?? 0)
    const unit = relative[2] ?? 'hora'
    if (!relative[1]) {
      exact = new Date(now.getTime() + 30 * 60_000)
    } else if (/^min/.test(unit)) {
      exact = new Date(now.getTime() + amount * 60_000)
    } else if (/^(hora|hrs?|hs?)/.test(unit)) {
      exact = new Date(now.getTime() + amount * 3_600_000)
    } else if (/^dia/.test(unit)) {
      date = addDays(today, amount)
    } else if (/^semana/.test(unit)) {
      date = addDays(today, amount * 7)
    } else {
      date = new Date(today.getFullYear(), today.getMonth() + amount, today.getDate())
    }
  }

  // 4) Fecha: se usa la primera forma que aparezca, en este orden de prioridad.
  if (!date && consume(/\bpasado\s+manana\b/)) date = addDays(today, 2)
  if (!date && consume(/\bmanana\b/)) date = addDays(today, 1)
  if (!date && consume(/\bhoy\b/)) date = today

  if (!date) {
    const m = consume(
      new RegExp(`\\b(?:el\\s+)?(?:dia\\s+)?(\\d{1,2})\\s+de\\s+(${MONTH_NAMES})(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`),
      (x) => Number(x[1]) >= 1 && Number(x[1]) <= 31,
    )
    if (m) {
      const month = MONTHS[m[2]]
      date = m[3] ? dateOrNull(Number(m[3]), month, Number(m[1])) : nextYearlyDate(month, Number(m[1]), today)
    }
  }

  if (!date) {
    const m = consume(
      /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
      (x) => Number(x[1]) >= 1 && Number(x[1]) <= 31 && Number(x[2]) >= 1 && Number(x[2]) <= 12,
    )
    if (m) {
      const month = Number(m[2]) - 1
      if (m[3]) {
        const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
        date = dateOrNull(year, month, Number(m[1]))
      } else {
        date = nextYearlyDate(month, Number(m[1]), today)
      }
    }
  }

  if (!date && consume(/\bfin\s+de\s+mes\b/)) {
    date = new Date(today.getFullYear(), today.getMonth() + 1, 0)
  }

  if (!date) {
    const m = consume(new RegExp(`\\b(?:(?:el|este)\\s+)?(?:proximo\\s+)?(${WEEKDAY_NAMES})\\b`))
    if (m) {
      const ahead = (WEEKDAYS[m[1]] - today.getDay() + 7) % 7 || 7
      date = addDays(today, ahead)
    }
  }

  if (!date && consume(/\b(?:la\s+)?(?:proxima\s+semana|semana\s+que\s+viene)\b/)) {
    date = addDays(today, 7)
  }

  if (!date) {
    const m = consume(/\b(?:el\s+dia\s+|el\s+|dia\s+)(\d{1,2})\b(?![:/\d])/, (x) => Number(x[1]) >= 1 && Number(x[1]) <= 31)
    if (m) date = nextDayOfMonth(Number(m[1]), today)
  }

  // 5) Armar la fecha y hora final.
  const partHour = part ? DAYPART_HOURS[part] : null
  if (!exact && !date && !time && partHour === null) return plain

  let dueAt
  let hasTime = true
  if (exact) {
    dueAt = exact
  } else {
    const dateIsExplicit = Boolean(date)
    const day = date ?? today
    let hour = defaultHour
    let min = 0
    if (time) {
      hour = time.hour
      min = time.min
    } else if (partHour !== null) {
      hour = partHour
    } else {
      hasTime = false
    }

    dueAt = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, min)

    // "A las 8" dicho a las 7pm: se entiende las 8 de la noche, no las de la mañana.
    if (time?.ambiguous && dueAt <= now && isSameDay(dueAt, now)) {
      const evening = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour + 12, min)
      if (evening > now) dueAt = evening
    }
    // Solo hora, sin día: si ya pasó hoy, es para mañana.
    if (!dateIsExplicit && dueAt <= now) {
      dueAt = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1, dueAt.getHours(), dueAt.getMinutes())
    }
  }

  // 6) El título es el texto original sin las partes reconocidas.
  const keep = raw.split('')
  for (const [start, end] of spans) for (let i = start; i < end; i += 1) keep[i] = ' '
  const title = cleanTitle(keep.join('')) || raw

  return { title, dueAt: dueAt.toISOString(), hasTime }
}
