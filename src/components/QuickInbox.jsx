import { useEffect, useMemo, useRef, useState } from 'react'
import { Bell, BellOff, ImagePlus, Mic, NotebookPen, Send, Wallet } from 'lucide-react'
import { useStore } from '../store/useStore'
import { useNotes } from '../store/useNotes'
import { useSaved } from '../store/useSaved'
import { storeImage, storePrepared } from '../lib/media'
import VoiceRecorder from './VoiceRecorder'
import { parseCapture } from '../lib/parseCapture'
import { extractPlannedAmount, parseExpense } from '../lib/parseExpense'
import { categoriesOfType, categoryById, guessCategory } from '../lib/categories'
import { addDays, formatDueLabel, localDateStr, startOfDay } from '../lib/dates'

const CHIP = 'inline-flex min-h-9 items-center gap-2 rounded-full bg-white/5 px-3 text-sm text-text'
const LINK = 'min-h-9 rounded-full px-2 text-sm text-text-muted hover:text-text'

function expenseDateLabel(dateStr) {
  const today = startOfDay(new Date())
  if (dateStr === localDateStr(today)) return 'hoy'
  if (dateStr === localDateStr(addDays(today, -1))) return 'ayer'
  return dateStr.slice(5).split('-').reverse().join('/')
}

// Campo único para todo: tareas, notas y gastos.
// - "Revisar correo mañana a las 9am" -> tarea con recordatorio
// - "Llamar a mamá"                  -> nota suelta
// - "gasté 450 en almuerzo"          -> gasto en Comida
// Antes de guardar muestra cómo lo entendió, y se puede corregir con un toque.
export default function QuickInbox({ onSaved }) {
  const [value, setValue] = useState('')
  const [ignoreDate, setIgnoreDate] = useState(false)
  const [asNote, setAsNote] = useState(false)
  const [categoryOverride, setCategoryOverride] = useState(null)
  const inputRef = useRef(null)
  const reminderHour = useStore((s) => s.settings.reminderHour)
  const addTransaction = useStore((s) => s.addTransaction)
  const addNote = useNotes((s) => s.addNote)
  const addSaved = useSaved((s) => s.addItem)
  const [recording, setRecording] = useState(false)
  const [savingMedia, setSavingMedia] = useState(false)
  const photoInput = useRef(null)

  const parsed = useMemo(() => parseCapture(value, new Date(), { defaultHour: reminderHour }), [value, reminderHour])
  const detectedExpense = useMemo(() => parseExpense(value), [value])
  const expense = asNote ? null : detectedExpense
  const categoryId = expense ? (categoryOverride && categoryById(categoryOverride)?.type === expense.type ? categoryOverride : expense.categoryId) : null
  const hasDate = Boolean(parsed.dueAt)
  const plannedFromTitle = useMemo(() => (hasDate ? extractPlannedAmount(parsed.title) : null), [hasDate, parsed.title])

  // En computadora el cursor queda listo para escribir; en el celular no se abre el teclado solo.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) inputRef.current?.focus()
  }, [])

  const reset = () => {
    setValue('')
    setIgnoreDate(false)
    setAsNote(false)
    setCategoryOverride(null)
  }

  const submit = (event) => {
    event.preventDefault()
    const text = value.trim()
    if (!text) return

    if (expense) {
      const tx = addTransaction(expense.amount, expense.type, categoryId, expense.note, expense.date)
      reset()
      onSaved?.({ kind: 'expense', tx, category: categoryById(categoryId) })
      return
    }

    const useDate = hasDate && !ignoreDate
    // "Pagar alquiler el 30 12,000": tarea con fecha y monto, queda reservada en el plan.
    const planned = useDate ? plannedFromTitle : null
    const extra = planned ? { amount: planned.amount, category_id: guessCategory(planned.title) ?? 'otros' } : {}
    const title = planned ? planned.title : parsed.title
    const note = addNote(useDate ? { text: title, dueAt: parsed.dueAt, hasTime: parsed.hasTime, extra } : { text })
    reset()
    onSaved?.({ kind: 'note', note })
  }

  const onKeyDown = (event) => {
    if (event.key === 'Escape') reset()
  }

  // Foto o voz desde aquí van directo a Guardado; lo escrito queda como descripción.
  const saveForever = async (attachments) => {
    const item = addSaved({ text: value, attachments })
    reset()
    onSaved?.({ kind: 'saved', item })
  }

  const addPhotos = async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'))
    if (images.length === 0) return
    setSavingMedia(true)
    try {
      const attachments = []
      for (const file of images) attachments.push(await storeImage(file))
      await saveForever(attachments)
    } catch (error) {
      onSaved?.({ kind: 'error', message: error.message })
    } finally {
      setSavingMedia(false)
    }
  }

  const onPaste = (event) => {
    const files = [...(event.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'))
    if (files.length > 0) {
      event.preventDefault()
      addPhotos(files)
    }
  }

  const onVoiceDone = async ({ blob, duration }) => {
    setRecording(false)
    setSavingMedia(true)
    try {
      await saveForever([await storePrepared({ type: 'audio', blob, duration })])
    } catch (error) {
      onSaved?.({ kind: 'error', message: error.message })
    } finally {
      setSavingMedia(false)
    }
  }

  const renderPreview = () => {
    if (!value.trim()) return null

    if (expense) {
      const options = categoriesOfType(expense.type)
      return (
        <div className="flex flex-wrap items-center gap-1">
          <span className={CHIP}>
            <Wallet size={16} className={expense.type === 'income' ? 'text-success' : 'text-warning'} aria-hidden="true" />
            {expense.type === 'income' ? 'Ingreso' : 'Gasto'} de RD$ {expense.amount.toLocaleString('es-DO')} · {expenseDateLabel(expense.date)}
          </span>
          <label htmlFor="inbox-category" className="sr-only">Categoría</label>
          <select
            id="inbox-category"
            value={categoryId}
            onChange={(e) => setCategoryOverride(e.target.value)}
            className="min-h-9 rounded-full border border-white/10 bg-surface px-3 text-sm text-text"
          >
            {options.map((c) => (
              <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
            ))}
          </select>
          <button type="button" onClick={() => setAsNote(true)} className={LINK}>
            Es una nota
          </button>
        </div>
      )
    }

    const switchBack = detectedExpense && (
      <button type="button" onClick={() => setAsNote(false)} className={LINK}>
        Es un gasto
      </button>
    )

    if (hasDate) {
      const label = formatDueLabel(parsed.dueAt, parsed.hasTime, new Date())
      return (
        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => setIgnoreDate((v) => !v)} className={`${CHIP} hover:bg-white/10`}>
            {ignoreDate ? (
              <>
                <BellOff size={16} className="text-text-muted" aria-hidden="true" />
                <span className="text-text-muted">Sin recordatorio · usar “{label}”</span>
              </>
            ) : (
              <>
                <Bell size={16} className="text-warning" aria-hidden="true" />
                <span>
                  Te lo recuerdo: {label}
                  {plannedFromTitle && ` · RD$ ${plannedFromTitle.amount.toLocaleString('es-DO')} apartados`}
                </span>
                <span className="text-text-muted">· quitar</span>
              </>
            )}
          </button>
          {switchBack}
        </div>
      )
    }

    return (
      <div className="flex flex-wrap items-center gap-1">
        <span className="inline-flex min-h-9 items-center gap-2 px-1 text-sm text-text-muted">
          <NotebookPen size={16} aria-hidden="true" /> Nota suelta, sin fecha
        </span>
        {switchBack}
      </div>
    )
  }

  return (
    <form onSubmit={submit} onPaste={onPaste} aria-label="Anotar algo rápido">
      <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-surface py-1 pl-4 pr-1 focus-within:border-warning/60">
        <label htmlFor="quick-inbox" className="sr-only">
          Nueva nota, recordatorio o gasto
        </label>
        <input
          id="quick-inbox"
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          enterKeyHint="send"
          autoComplete="off"
          autoCapitalize="sentences"
          placeholder="Anota algo… o “gasté 350 en almuerzo”"
          className="min-h-12 w-full bg-transparent text-base text-text outline-none placeholder:text-text-muted/70"
        />
        {/* Sin texto: foto y voz. Con texto: foto (con ese texto como descripción) y enviar. */}
        <button
          type="button"
          onClick={() => photoInput.current?.click()}
          disabled={savingMedia || recording}
          aria-label="Guardar una foto en Guardado"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted transition-colors hover:bg-white/5 hover:text-text disabled:opacity-30"
        >
          <ImagePlus size={20} aria-hidden="true" />
        </button>
        {value.trim() ? (
          <button
            type="submit"
            aria-label={expense ? 'Registrar gasto' : 'Guardar nota'}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-warning transition-opacity hover:bg-white/5"
          >
            <Send size={20} aria-hidden="true" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setRecording(true)}
            disabled={savingMedia || recording}
            aria-label="Grabar una nota de voz en Guardado"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-text-muted transition-colors hover:bg-white/5 hover:text-text disabled:opacity-30"
          >
            <Mic size={20} aria-hidden="true" />
          </button>
        )}
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            addPhotos(e.target.files ?? [])
            e.target.value = ''
          }}
        />
      </div>

      {recording && (
        <div className="pt-2">
          <VoiceRecorder onDone={onVoiceDone} onCancel={() => setRecording(false)} />
        </div>
      )}

      <div className="min-h-9 px-1 pt-2" aria-live="polite">
        {savingMedia ? <span className="text-sm text-text-muted">Guardando…</span> : renderPreview()}
      </div>
    </form>
  )
}
