import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { MAX_RECORDING_SECONDS, formatDuration, pickAudioMime } from '../lib/saved'

const ERRORS = {
  NotAllowedError: 'Necesito permiso para usar el micrófono. Puedes darlo en los ajustes del navegador.',
  NotFoundError: 'No encontré un micrófono en este dispositivo.',
  insecure: 'Para grabar, abre la app publicada (con https) o desde esta computadora.',
  unsupported: 'Este navegador no permite grabar audio.',
}

// Graba una nota de voz de hasta 3 minutos. Empieza sola al abrirse.
// onDone({ blob, duration }) al tocar "Listo"; onCancel() al descartar.
export default function VoiceRecorder({ onDone, onCancel }) {
  const [seconds, setSeconds] = useState(0)
  const [status, setStatus] = useState('starting') // starting | recording | error
  const [error, setError] = useState('')
  const recorderRef = useRef(null)
  const discardRef = useRef(false)
  const doneRef = useRef(onDone)
  const cancelRef = useRef(onCancel)

  useEffect(() => {
    doneRef.current = onDone
    cancelRef.current = onCancel
  })

  useEffect(() => {
    let stream = null
    let timer = null
    let stopped = false
    discardRef.current = false

    const fail = (key) => {
      setError(ERRORS[key] ?? 'No pude empezar a grabar. Inténtalo otra vez.')
      setStatus('error')
    }

    const start = async () => {
      if (!window.isSecureContext) return fail('insecure')
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') return fail('unsupported')
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch (err) {
        return fail(err?.name)
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return undefined
      }

      const mimeType = pickAudioMime((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      const chunks = []
      const startedAt = Date.now()
      recorder.ondataavailable = (event) => event.data.size > 0 && chunks.push(event.data)
      recorder.onstop = () => {
        clearInterval(timer)
        stream.getTracks().forEach((t) => t.stop())
        if (discardRef.current) return
        const duration = Math.min(MAX_RECORDING_SECONDS, (Date.now() - startedAt) / 1000)
        const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' })
        doneRef.current?.({ blob, duration })
      }
      recorder.start(250)
      recorderRef.current = recorder
      setStatus('recording')

      timer = setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000
        setSeconds(elapsed)
        if (elapsed >= MAX_RECORDING_SECONDS && recorder.state === 'recording') recorder.stop()
      }, 250)
      return undefined
    }

    start()

    // Al cerrar la pantalla (o en el doble montaje de desarrollo) se suelta el micrófono.
    return () => {
      stopped = true
      discardRef.current = true
      clearInterval(timer)
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
      stream?.getTracks().forEach((t) => t.stop())
      recorderRef.current = null
    }
  }, [])

  const finish = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  const cancel = () => {
    discardRef.current = true
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    cancelRef.current?.()
  }

  const percent = Math.min(100, (seconds / MAX_RECORDING_SECONDS) * 100)

  if (status === 'error') {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-2xl bg-white/5 p-3 text-sm">
        <p className="flex-1 text-text">{error}</p>
        <button type="button" onClick={() => cancelRef.current?.()} className="min-h-9 rounded-lg px-2 text-text-muted hover:text-text">
          Cerrar
        </button>
      </div>
    )
  }

  return (
    <div className="animate-fade-in space-y-2 rounded-2xl bg-white/5 p-3" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full bg-warning ${status === 'recording' ? 'animate-pulse' : 'opacity-40'}`} aria-hidden="true" />
        <p className="flex-1 text-sm text-text">
          {status === 'recording' ? 'Grabando' : 'Preparando el micrófono…'}{' '}
          <span className="tabular-nums text-text-muted">
            {formatDuration(seconds)} / {formatDuration(MAX_RECORDING_SECONDS)}
          </span>
        </p>
        <button type="button" onClick={cancel} aria-label="Descartar grabación" className="flex h-10 w-10 items-center justify-center rounded-full text-text-muted hover:bg-white/5 hover:text-text">
          <X size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={finish}
          disabled={status !== 'recording'}
          className="flex min-h-10 items-center gap-1 rounded-xl bg-success/20 px-3 text-sm font-medium text-success hover:bg-success/30 disabled:opacity-50"
        >
          <Check size={16} aria-hidden="true" /> Listo
        </button>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
        <div className="h-full rounded-full bg-warning/70 transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}
