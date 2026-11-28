import { localDateStr } from './dates.js'

// Copia de seguridad en un único archivo JSON. Sirve para no perder nada si se borra
// el navegador y para pasar los datos de un dispositivo a otro hasta tener sincronización.

export const BACKUP_VERSION = 1
const COLLECTIONS = ['transactions', 'debts', 'subscriptions', 'notes', 'incomes', 'fixedPayments', 'saved']

// media: { [id]: 'data:image/jpeg;base64,...' } con las fotos y audios de Guardado.
export function buildBackup({ transactions, debts, subscriptions, notes, incomes = [], fixedPayments = [], saved = [], media = {}, budget, settings }, now = new Date()) {
  return {
    app: 'fianza',
    version: BACKUP_VERSION,
    exported_at: now.toISOString(),
    data: { transactions, debts, subscriptions, notes, incomes, fixedPayments, saved, budget, settings },
    media,
  }
}

export function backupFileName(now = new Date()) {
  return `fianza-respaldo-${localDateStr(now)}.json`
}

export function parseBackup(text) {
  let parsed
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('El archivo no es un JSON válido.')
  }
  if (!parsed || parsed.app !== 'fianza' || typeof parsed.version !== 'number' || typeof parsed.data !== 'object') {
    throw new Error('Este archivo no parece una copia de Fianza.')
  }
  if (parsed.version > BACKUP_VERSION) {
    throw new Error('La copia viene de una versión más nueva de la app. Actualiza e inténtalo de nuevo.')
  }

  const data = { budget: Number(parsed.data.budget) || 0 }
  for (const key of COLLECTIONS) {
    const list = Array.isArray(parsed.data[key]) ? parsed.data[key] : []
    data[key] = list.filter((item) => item && typeof item === 'object' && typeof item.id === 'string')
  }
  // Archivos adjuntos: solo se aceptan textos "data:..." con id.
  data.media = {}
  if (parsed.media && typeof parsed.media === 'object') {
    for (const [id, value] of Object.entries(parsed.media)) {
      if (typeof value === 'string' && value.startsWith('data:')) data.media[id] = value
    }
  }
  return data
}

// Une dos listas por id. Gana el registro con updated_at más reciente;
// si no tienen updated_at (movimientos, deudas), se conserva el que ya está.
export function mergeById(current, incoming) {
  const byId = new Map(current.map((item) => [item.id, item]))
  let added = 0
  let updated = 0
  for (const item of incoming) {
    const existing = byId.get(item.id)
    if (!existing) {
      byId.set(item.id, item)
      added += 1
    } else if (item.updated_at && existing.updated_at && new Date(item.updated_at) > new Date(existing.updated_at)) {
      byId.set(item.id, item)
      updated += 1
    }
  }
  return { items: Array.from(byId.values()), added, updated }
}

export function mergeBackup(current, incoming) {
  const result = { budget: current.budget > 0 ? current.budget : incoming.budget }
  const summary = { added: 0, updated: 0 }
  for (const key of COLLECTIONS) {
    const { items, added, updated } = mergeById(current[key] ?? [], incoming[key] ?? [])
    result[key] = items
    summary.added += added
    summary.updated += updated
  }
  return { data: result, summary }
}

// Descarga el archivo. En iPhone (app instalada) la descarga directa no siempre
// funciona, así que primero se intenta el menú de compartir.
export async function saveBackupFile(backup, now = new Date()) {
  const name = backupFileName(now)
  const json = JSON.stringify(backup, null, 2)
  const file = new File([json], name, { type: 'application/json' })

  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Copia de Fianza' })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
    }
  }

  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'downloaded'
}
