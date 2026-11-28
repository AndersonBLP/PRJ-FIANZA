import { useEffect, useState } from 'react'
import { loadMedia } from '../lib/media'
import { useCloud } from '../store/useCloud'

// Abre un archivo guardado (foto o audio) y da una URL para mostrarlo.
// La URL se libera al salir de la pantalla.
export function useMediaUrl(id) {
  const [state, setState] = useState({ id: null, url: null, missing: false })

  // Cuando la nube baja fotos o audios nuevos, se vuelve a buscar el que faltaba.
  const tick = useCloud((s) => s.mediaTick)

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
  }, [id, tick])

  return state.id === id ? state : { id, url: null, missing: false }
}
