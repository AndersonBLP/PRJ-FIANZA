import { v4 as uuidv4 } from 'uuid'
import { normalize } from './text.js'

// "Guardado": notas para siempre (no son pendientes). Pueden tener texto, fotos y audios.
// {
//   id, text,
//   attachments: [{ id, type: 'image'|'audio', mime, size, width?, height?, duration? }],
//   pinned, created_at, updated_at, deleted_at
// }
// Los archivos viven aparte (lib/media.js), así la lista carga rápido.

export const MAX_IMAGE_SIDE = 1600
export const MAX_RECORDING_SECONDS = 180
const TOMBSTONE_KEEP_DAYS = 30

export function createSavedItem({ text = '', attachments = [] }, now = new Date()) {
  const iso = now.toISOString()
  return { id: uuidv4(), text: text.trim(), attachments, pinned: false, created_at: iso, updated_at: iso, deleted_at: null }
}

export function itemKind(item) {
  if (item.attachments?.some((a) => a.type === 'audio')) return 'audio'
  if (item.attachments?.some((a) => a.type === 'image')) return 'image'
  return 'text'
}

// Fijadas primero; después, lo más nuevo arriba.
export function sortSaved(items) {
  return [...items].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.created_at.localeCompare(a.created_at))
}

// Búsqueda sin tildes ni mayúsculas; "foto" y "voz" encuentran adjuntos aunque no tengan texto.
export function matchesQuery(item, query) {
  const words = normalize(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const extra = (item.attachments ?? []).map((a) => (a.type === 'image' ? 'foto fotos imagen' : 'voz audio nota de voz')).join(' ')
  const haystack = `${normalize(item.text)} ${extra}`
  return words.every((w) => haystack.includes(w))
}

export function filterSaved(items, { query = '', kind = 'all' } = {}) {
  return sortSaved(items.filter((i) => !i.deleted_at && (kind === 'all' || itemKind(i) === kind) && matchesQuery(i, query)))
}

// Borrados de hace más de 30 días: se eliminan del todo, junto con sus archivos.
export function expireSaved(items, now = new Date()) {
  const limit = now.getTime() - TOMBSTONE_KEEP_DAYS * 86_400_000
  const removedMediaIds = []
  const kept = items.filter((item) => {
    if (item.deleted_at && new Date(item.deleted_at).getTime() < limit) {
      removedMediaIds.push(...(item.attachments ?? []).map((a) => a.id))
      return false
    }
    return true
  })
  return { items: kept.length === items.length ? items : kept, removedMediaIds }
}

// Tamaño final de una foto: el lado más largo queda en 1600 px como máximo.
export function fitWithin(width, height, max = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height))
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.round(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}

// Formato de audio que entienden iPhone y PC. Se prefiere MP4 porque Safari no
// siempre reproduce WebM; Chrome reciente también graba en MP4.
export function pickAudioMime(isTypeSupported) {
  const options = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
  return options.find((type) => isTypeSupported(type)) ?? ''
}

export function formatBytes(bytes) {
  if (!(bytes > 0)) return '0 MB'
  const mb = bytes / (1024 * 1024)
  return mb < 1 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${mb.toFixed(mb < 10 ? 1 : 0)} MB`
}
