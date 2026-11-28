import { useEffect, useState } from 'react'
import { loadMedia } from '../lib/media'

// Abre un archivo guardado (foto o audio) y da una URL para mostrarlo.
// La URL se libera al salir de la pantalla.
export function useMediaUrl(id) {
  const [state, setState] = useState({ id: null, url: null, missing: false })

  useEffect(() => {
    let url = null
    let cancelled = false
    loadMedia(id).then((blob) => {
      if (cancelled) return
      if (!blob) {
        setState({ id, url: null, missing: true })
        return
      }
      url = URL.createObjectURL(blob)
      setState({ id, url, missing: false })
    })
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [id])

  return state.id === id ? state : { id, url: null, missing: false }
}
