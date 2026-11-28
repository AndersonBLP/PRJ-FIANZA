// Motor de sincronización de Fianza. No sabe nada de Supabase ni del navegador:
// recibe "adaptadores" (cómo leer y escribir cada colección) y un "remoto" (cómo bajar y
// subir). Así se prueba con dos dispositivos simulados.
//
// Cómo funciona:
// - Cada elemento (un movimiento, una nota...) se identifica por su id.
// - El motor recuerda qué versión de cada elemento ya está en la nube (huella en "known").
//   Si la huella de lo local cambió, se sube; si un elemento desapareció, se sube su borrado.
//   Por eso las pantallas no tienen que avisar de cada cambio.
// - Primero baja lo nuevo de la nube, luego sube lo local. Si hay un conflicto gana el más reciente.

export const COLLECTIONS = ['transactions', 'debts', 'subscriptions', 'notes', 'incomes', 'fixed_payments', 'saved', 'meta']

export function emptyState(userId = null) {
  return { userId, cursor: null, known: {}, uploaded: {} }
}

// Texto igual para el mismo contenido, sin importar el orden de las claves.
export function stableStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null'
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(value[k])}`).join(',')}}`
}

// Huella corta (cyrb53) de un texto.
export function hashText(text) {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i += 1) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

export const hashItem = (item) => hashText(stableStringify(item))

function cloneKnown(known) {
  const copy = {}
  for (const [collection, entries] of Object.entries(known ?? {})) copy[collection] = { ...entries }
  return copy
}

// adapters[colección] = { get(): elementos, apply(subidos, idsQuitados) }
// remote = { pull(cursor, límite): filas, push(filas): cuántas se aplicaron }
export async function runSync({ adapters, remote, state, now = () => new Date().toISOString(), pageSize = 500, batchSize = 100 }) {
  const next = { ...state, known: cloneKnown(state.known) }
  const stats = { pulled: 0, applied: 0, removed: 0, pushed: 0 }

  // ---------- 1. Bajar lo nuevo de la nube
  const rows = []
  let cursor = state.cursor
  for (;;) {
    const page = await remote.pull(cursor, pageSize)
    rows.push(...page)
    const last = page.at(-1)?.server_updated_at
    if (page.length < pageSize || !last || last === cursor) break
    cursor = last
  }
  if (rows.length > 0) cursor = rows.at(-1).server_updated_at
  stats.pulled = rows.length

  const nowIso = now()
  const nowMs = Date.parse(nowIso)
  const active = COLLECTIONS.filter((name) => adapters[name])
  const local = Object.fromEntries(active.map((name) => [name, new Map(adapters[name].get().map((item) => [item.id, item]))]))
  const changes = Object.fromEntries(active.map((name) => [name, { upserts: new Map(), removed: new Set() }]))

  for (const row of rows) {
    const name = row.collection
    if (!local[name]) continue
    const known = (next.known[name] ??= {})
    const entry = known[row.id]
    const item = local[name].get(row.id)
    const remoteMs = Date.parse(row.updated_at)

    // "Sucio": lo local cambió desde la última vez que se sincronizó (o se restauró algo borrado).
    const dirty = Boolean(item) && (!entry || entry.del !== undefined || entry.h !== hashItem(item))
    const stamp = item && (entry?.del !== undefined || !item.updated_at ? nowMs : Date.parse(item.updated_at))

    if (row.deleted_at) {
      if (dirty && stamp > remoteMs) continue // lo local es más nuevo: se vuelve a subir
      if (item) {
        local[name].delete(row.id)
        changes[name].upserts.delete(row.id)
        changes[name].removed.add(row.id)
      }
      known[row.id] = { del: row.updated_at }
      continue
    }

    // Lo borré aquí y todavía no se había avisado: el borrado local gana.
    if (!item && entry?.h !== undefined) continue
    if (dirty && stamp >= remoteMs) continue

    known[row.id] = { h: hashItem(row.data) }
    if (!item || hashItem(item) !== hashItem(row.data)) {
      local[name].set(row.id, row.data)
      changes[name].removed.delete(row.id)
      changes[name].upserts.set(row.id, row.data)
    }
  }

  for (const name of active) {
    const { upserts, removed } = changes[name]
    if (upserts.size === 0 && removed.size === 0) continue
    await adapters[name].apply([...upserts.values()], [...removed])
    stats.applied += upserts.size
    stats.removed += removed.size
  }
  next.cursor = cursor

  // ---------- 2. Subir lo local que cambió
  const outgoing = []
  for (const name of active) {
    const known = (next.known[name] ??= {})
    const present = new Set()
    for (const item of adapters[name].get()) {
      present.add(item.id)
      const entry = known[item.id]
      const hash = hashItem(item)
      if (entry?.h === hash) continue
      const updatedAt = item.updated_at && entry?.del === undefined ? item.updated_at : nowIso
      outgoing.push({ row: { collection: name, id: item.id, data: item, updated_at: updatedAt, deleted_at: null }, hash })
    }
    for (const [id, entry] of Object.entries(known)) {
      if (entry.h !== undefined && !present.has(id)) {
        outgoing.push({ row: { collection: name, id, data: { id }, updated_at: nowIso, deleted_at: nowIso }, del: nowIso })
      }
    }
  }

  let error = null
  for (let i = 0; i < outgoing.length; i += batchSize) {
    const batch = outgoing.slice(i, i + batchSize)
    try {
      await remote.push(batch.map((o) => o.row))
    } catch (err) {
      error = err
      break
    }
    for (const o of batch) {
      next.known[o.row.collection][o.row.id] = o.del ? { del: o.del } : { h: o.hash }
    }
    stats.pushed += batch.length
  }

  return { state: next, stats, error }
}
