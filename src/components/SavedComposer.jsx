import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Mic, X } from 'lucide-react'
import { v4 as uuidv4 } from 'uuid'
import { compressImage, storePrepared } from '../lib/media'
import { formatDuration } from '../lib/saved'
import VoiceRecorder from './VoiceRecorder'

const ICON_BUTTON = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-text-muted transition-colors hover:bg-white/5 hover:text-text disabled:opacity-40'
const isDesktop = () => window.matchMedia('(pointer: fine)').matches

// Escribir, adjuntar fotos (o pegarlas con Ctrl+V) y grabar audio antes de guardar.
// Los archivos se guardan solo al tocar "Guardar", así no quedan sueltos si se cancela.
export default function SavedComposer({ onSave, onError }) {
  const [text, setText] = useState('')
  const [pending, setPending] = useState([]) // { key, type, blob, url, width, height, duration }
  const [recording, setRecording] = useState(false)
  const [busy, setBusy] = useState(false)
  const fileInput = useRef(null)
  const pendingRef = useRef(pending)

  useEffect(() => {
    pendingRef.current = pending
  })
  // Al salir de la pantalla se liberan las vistas previas.
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.url)), [])

  const addImages = async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) return
    setBusy(true)
    try {
      for (const file of images) {
        const { blob, width, height } = await compressImage(file)
        setPending((list) => [...list, { key: uuidv4(), type: 'image', blob, width, height, url: URL.createObjectURL(blob) }])
      }
    } catch (error) {
      onError?.(error.message)
    } finally {
      setBusy(false)
    }
  }

  const onPaste = (event) => {
    const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
    if (files.length > 0) {
      event.preventDefault()
      addImages(files)
    }
  }

  const removePending = (key) =>
    setPending((list) => {
      const target = list.find((p) => p.key === key)
      if (target) URL.revokeObjectURL(target.url)
      return list.filter((p) => p.key !== key)
    })

  const canSave = (text.trim() || pending.length > 0) && !busy && !recording

  const submit = async (event) => {
    event?.preventDefault()
    if (!canSave) return
    setBusy(true)
    try {
      const attachments = []
      for (const p of pending) attachments.push(await storePrepared(p))
      onSave({ text, attachments })
      pending.forEach((p) => URL.revokeObjectURL(p.url))
      setPending([])
      setText('')
    } catch (error) {
      onError?.(`No se pudo guardar: ${error.message}`)
    } finally {
      setBusy(false)
    }
  }

  // En computadora: Enter guarda y Shift+Enter hace salto de línea.
  // En el celular, Enter siempre es salto de línea y se guarda con el botón.
  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey && isDesktop()) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <form onSubmit={submit} aria-label="Guardar algo para siempre" className="glass space-y-3 rounded-3xl p-3" onPaste={onPaste}>
      <label htmlFor="saved-text" className="sr-only">Texto para guardar</label>
      <textarea
        id="saved-text"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        rows={Math.min(8, Math.max(2, text.split('\n').length))}
        placeholder="Guarda algo para siempre: una receta, una talla, dónde parqueaste…"
        className="w-full resize-none bg-transparent px-2 pt-1 text-base text-text outline-none placeholder:text-text-muted/70"
      />

      {pending.length > 0 && (
        <ul className="flex flex-wrap gap-2 px-1" aria-label="Adjuntos por guardar">
          {pending.map((p) => (
            <li key={p.key} className="relative">
              {p.type === 'image' ? (
                <img src={p.url} alt="Foto por guardar" className="h-20 w-20 rounded-xl object-cover" />
              ) : (
                <span className="flex h-20 min-w-28 flex-col items-center justify-center gap-1 rounded-xl bg-white/5 px-3 text-xs text-text">
                  <Mic size={18} className="text-warning" aria-hidden="true" /> Voz · {formatDuration(p.duration)}
                </span>
              )}
              <button
                type="button"
                onClick={() => removePending(p.key)}
                aria-label={p.type === 'image' ? 'Quitar foto' : 'Quitar nota de voz'}
                className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full border border-white/10 bg-surface text-text-muted hover:text-text"
              >
                <X size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {recording && (
        <VoiceRecorder
          onCancel={() => setRecording(false)}
          onDone={({ blob, duration }) => {
            setRecording(false)
            setPending((list) => [...list, { key: uuidv4(), type: 'audio', blob, duration, url: URL.createObjectURL(blob) }])
          }}
        />
      )}

      <div className="flex items-center gap-1">
        <button type="button" onClick={() => fileInput.current?.click()} disabled={busy || recording} aria-label="Adjuntar foto" className={ICON_BUTTON}>
          <ImagePlus size={20} aria-hidden="true" />
        </button>
        <button type="button" onClick={() => setRecording(true)} disabled={busy || recording} aria-label="Grabar nota de voz" className={ICON_BUTTON}>
          <Mic size={20} aria-hidden="true" />
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            addImages(e.target.files ?? [])
            e.target.value = ''
          }}
        />
        <span className="flex-1 px-1 text-xs text-text-muted">{busy ? 'Preparando…' : 'Fotos, voz o texto'}</span>
        <button type="submit" disabled={!canSave} className="min-h-10 rounded-xl bg-primary px-4 text-sm font-medium text-white hover:bg-primary/90 disabled:opacity-40">
          Guardar
        </button>
      </div>
    </form>
  )
}
