import { useCallback, useEffect, useRef, useState } from 'react'

// Aviso breve con acción opcional ("Deshacer"). Se cierra solo.
export function useToast(durationMs = 6000) {
  const [toast, setToast] = useState(null)
  const timer = useRef(null)

  const dismiss = useCallback(() => {
    clearTimeout(timer.current)
    setToast(null)
  }, [])

  const show = useCallback(
    (message, action = null) => {
      clearTimeout(timer.current)
      setToast({ message, action, id: Date.now() })
      timer.current = setTimeout(() => setToast(null), durationMs)
    },
    [durationMs],
  )

  useEffect(() => () => clearTimeout(timer.current), [])

  return { toast, show, dismiss }
}
