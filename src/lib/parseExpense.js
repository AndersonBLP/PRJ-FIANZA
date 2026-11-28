import { normalize, capitalize, blankSpans, trimFiller } from './text.js'
import { DEFAULT_CATEGORY, guessCategory } from './categories.js'
import { addDays, localDateStr, startOfDay } from './dates.js'

// Reconoce gastos e ingresos escritos en el campo rápido:
//   "gasté 450 en almuerzo"        -> gasto RD$ 450, Comida, nota "Almuerzo"
//   "pagué la luz 1,500 ayer"      -> gasto RD$ 1,500, Servicios, nota "Luz", fecha de ayer
//   "$300 taxi"                    -> gasto RD$ 300, Transporte
//   "me pagaron la quincena 15 mil"-> ingreso RD$ 15,000, Salario
// Solo se activa con un verbo en pasado (gasté, pagué, compré...) o con "RD$"/"$", para que
// frases como "Comprar 3 manzanas" o "Pagar luz el 15" sigan siendo notas.

const EXPENSE_RE = /\b(?:gaste|gastamos|pague|pagamos|compre|compramos)\b/
const INCOME_RE = /\b(?:cobre|me pagaron|recibi|me depositaron)\b/
const AMOUNT_RE = /(rd\$|\$)?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?:\s?(mil)\b|(k)\b)?/g
// Un número justo después de estas palabras es un día o una hora, no un monto.
const NOT_AMOUNT_BEFORE = /\b(?:el|dia|las?|a las)\s*$/

const DAY_WORDS = [
  [/\b(?:anteayer|antier)\b/, -2],
  [/\bayer\b/, -1],
  [/\bhoy\b/, 0],
]

export function parseExpense(input, now = new Date()) {
  const raw = (input ?? '').trim()
  if (!raw) return null
  const norm = normalize(raw)
  if (norm.length !== raw.length) return null

  const spans = []
  const take = (re) => {
    const match = re.exec(norm)
    if (match) spans.push([match.index, match.index + match[0].length])
    return match
  }

  const income = take(INCOME_RE)
  const expense = income ? null : take(EXPENSE_RE)

  let amount = null
  let hasCurrency = false
  for (const match of norm.matchAll(AMOUNT_RE)) {
    if (NOT_AMOUNT_BEFORE.test(norm.slice(0, match.index))) continue
    const whole = Number(match[2].replace(/,/g, ''))
    const value = (whole + (match[3] ? Number(`0.${match[3]}`) : 0)) * (match[4] || match[5] ? 1000 : 1)
    if (!(value > 0)) continue
    amount = Math.round(value * 100) / 100
    hasCurrency = Boolean(match[1])
    spans.push([match.index, match.index + match[0].length])
    break
  }

  if (amount === null || !(income || expense || hasCurrency)) return null

  let date = startOfDay(now)
  for (const [re, offset] of DAY_WORDS) {
    const match = re.exec(norm)
    if (match) {
      spans.push([match.index, match.index + match[0].length])
      date = addDays(date, offset)
      break
    }
  }

  const type = income ? 'income' : 'expense'
  const note = capitalize(trimFiller(blankSpans(raw, spans)))
  const categoryId = guessCategory(note || raw, type) ?? guessCategory(raw, type) ?? DEFAULT_CATEGORY[type]

  return { type, amount, categoryId, note, date: localDateStr(date) }
}

// Monto dentro de una tarea de pago: "Pagar alquiler 12,000" -> { title: 'Pagar alquiler', amount: 12000 }.
// Así una tarea con monto queda como pago planeado en el plan del ciclo.
export function extractPlannedAmount(title) {
  const raw = (title ?? '').trim()
  const norm = normalize(raw)
  if (norm.length !== raw.length || !PAY_RE.test(norm)) return null
  for (const match of norm.matchAll(AMOUNT_RE)) {
    if (NOT_AMOUNT_BEFORE.test(norm.slice(0, match.index))) continue
    const whole = Number(match[2].replace(/,/g, ''))
    const value = (whole + (match[3] ? Number(`0.${match[3]}`) : 0)) * (match[4] || match[5] ? 1000 : 1)
    if (!(value >= 50 || match[1])) continue
    const rest = trimFiller(blankSpans(raw, [[match.index, match.index + match[0].length]]))
    return { title: rest || raw, amount: Math.round(value * 100) / 100 }
  }
  return null
}

const PAY_RE = /\b(?:pagar|pago|paga|abonar|abono)\b(?:\s+(?:del|de|el|las|la|los|al|a)\b)*/

// Si una tarea es un pago ("Pagar la luz"), sugiere cómo registrarlo: con el monto y la
// categoría de la última vez que se pagó lo mismo, o con una categoría adivinada.
export function paymentSuggestion(text, transactions = []) {
  const raw = (text ?? '').trim()
  const norm = normalize(raw)
  const match = PAY_RE.exec(norm)
  if (!match) return null

  const subject = capitalize(trimFiller(blankSpans(raw, [[match.index, match.index + match[0].length]]))) || capitalize(raw)
  const key = normalize(subject)
  const previous = transactions
    .filter((t) => t.type === 'expense' && normalize(t.note) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0]

  return {
    note: subject,
    amount: previous?.amount ?? null,
    categoryId: previous?.category_id ?? guessCategory(subject) ?? DEFAULT_CATEGORY.expense,
  }
}
