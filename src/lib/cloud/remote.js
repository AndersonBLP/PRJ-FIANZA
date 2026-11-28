// Conexión real con Supabase: tabla "records" y carpeta privada "media".

export function makeRemote(supabase) {
  return {
    // Cambios nuevos desde "cursor" (la hora del servidor de la última fila ya recibida).
    async pull(cursor, limit) {
      let query = supabase
        .from('records')
        .select('collection, id, data, updated_at, deleted_at, server_updated_at')
        .order('server_updated_at', { ascending: true })
        .limit(limit)
      if (cursor) query = query.gt('server_updated_at', cursor)
      const { data, error } = await query
      if (error) throw error
      return data ?? []
    },

    // Gana el más reciente: si otro dispositivo ya subió algo más nuevo, la fila vieja se ignora.
    async push(rows) {
      const { error } = await supabase.rpc('push_records', { payload: rows })
      if (error) throw error
    },
  }
}

const isNotFound = (error) =>
  String(error?.statusCode) === '404' || /not.?found|no such key/i.test(`${error?.message ?? ''} ${error?.error ?? ''}`)

export function makeMediaApi(supabase, userId) {
  const bucket = supabase.storage.from('media')
  return {
    async upload(id, blob) {
      const { error } = await bucket.upload(`${userId}/${id}`, blob, {
        upsert: true,
        contentType: blob.type || 'application/octet-stream',
      })
      if (error) throw error
    },

    // Devuelve null si todavía no existe (el otro dispositivo aún no lo subió).
    async download(id, mime) {
      const { data, error } = await bucket.download(`${userId}/${id}`)
      if (error) {
        if (isNotFound(error)) return null
        throw error
      }
      // La nube a veces pierde detalles del tipo ("audio/mp4;codecs=opus"): se restaura el original.
      return mime && data.type !== mime ? new Blob([data], { type: mime }) : data
    },
  }
}
