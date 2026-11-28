import { useEffect } from 'react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { useSaved } from '../store/useSaved'
import { initCloud } from '../lib/cloud/cloudSync'

// Enciende la nube cuando los datos de este dispositivo ya cargaron.
export function useCloudSync() {
  const moneyReady = useStore((s) => s.ready)
  const notesReady = useNotes((s) => s.ready)
  const savedReady = useSaved((s) => s.ready)
  const ready = moneyReady && notesReady && savedReady

  useEffect(() => {
    if (ready) initCloud()
  }, [ready])
}
