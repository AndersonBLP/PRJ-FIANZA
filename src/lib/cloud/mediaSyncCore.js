// Subida y bajada de fotos y audios de "Guardado". Sin Supabase ni navegador: recibe
// - media: dónde están los archivos en este dispositivo ({ has, load, save })
// - api:   cómo subir y bajar de la nube ({ upload(id, blob), download(id) })
// Así se puede probar con dos dispositivos simulados.

const RETRY_MS = 60_000
const missingUntil = new Map() // archivos que otro dispositivo todavía no subió

export function resetMediaRetries() {
  missingUntil.clear()
}

// Devuelve { uploaded, downloaded, errors }. "state.uploaded" se actualiza con lo ya subido.
export async function syncMedia({ savedItems, state, media, api, now = Date.now(), limit = 2 }) {
  const wanted = savedItems.filter((i) => !i.deleted_at).flatMap((i) => i.attachments ?? [])
  const result = { uploaded: 0, downloaded: 0, errors: 0 }
  const tasks = []

  for (const attachment of wanted) {
    tasks.push(async () => {
      try {
        const hasLocal = await media.has(attachment.id)
        if (hasLocal && !state.uploaded[attachment.id]) {
          await api.upload(attachment.id, await media.load(attachment.id))
          state.uploaded[attachment.id] = true
          result.uploaded += 1
        } else if (!hasLocal) {
          if ((missingUntil.get(attachment.id) ?? 0) > now) return
          const blob = await api.download(attachment.id, attachment.mime)
          if (!blob) {
            missingUntil.set(attachment.id, now + RETRY_MS)
            return
          }
          await media.save(attachment.id, blob)
          state.uploaded[attachment.id] = true // ya está en la nube: no se vuelve a subir
          result.downloaded += 1
        }
      } catch (error) {
        result.errors += 1
        console.error('Archivo de Guardado', attachment.id, error)
      }
    })
  }

  // De a pocos a la vez, para no saturar la conexión del teléfono.
  const queue = [...tasks]
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      while (queue.length > 0) await queue.shift()()
    }),
  )
  return result
}
