import { create } from 'zustand'
import { KEYS, load, onExternalChange, save } from '../lib/storage.js'
import { createNote, expireNotes, snoozedFields } from '../lib/notes.js'

let initPromise = null

export const useNotes = create((set, get) => {
  // Devuelve la promesa del guardado, por si hace falta esperar a que termine.
  const commit = (notes) => {
    set({ notes })
    return save(KEYS.notes, notes)
  }

  // Aplica cambios a una nota y actualiza updated_at (necesario para sincronizar después).
  const patch = (id, changes) => {
    const now = new Date().toISOString()
    commit(get().notes.map((n) => (n.id === id ? { ...n, ...changes, updated_at: now } : n)))
  }

  return {
    ready: false,
    notes: [],

    addNote: (input) => {
      const note = createNote(input)
      commit([note, ...get().notes])
      return note
    },

    toggleDone: (id) => {
      const note = get().notes.find((n) => n.id === id)
      if (!note) return
      const now = new Date().toISOString()
      patch(id, note.done ? { done: false, done_at: null } : { done: true, done_at: now, ack_at: now })
    },

    snooze: (id, kind, defaultHour) => patch(id, snoozedFields(kind, new Date(), defaultHour)),

    // "Ahora no": el usuario vio el aviso, la nota sigue pendiente.
    acknowledge: (id) => patch(id, { ack_at: new Date().toISOString() }),

    markNotified: (ids) => {
      const now = new Date().toISOString()
      commit(get().notes.map((n) => (ids.includes(n.id) ? { ...n, notified_at: now, updated_at: now } : n)))
    },

    removeNote: (id) => patch(id, { deleted_at: new Date().toISOString() }),
    restoreNote: (id) => patch(id, { deleted_at: null }),

    setNotes: (notes) => commit(notes),

    // Agrega varias notas ya creadas (recordatorios de pagos fijos y cuotas).
    addNotes: (list) => {
      if (list.length > 0) commit([...list, ...get().notes])
    },

    // Despeja las tareas hechas hace más de 7 días.
    cleanup: () => {
      const { notes, changed } = expireNotes(get().notes)
      if (changed) commit(notes)
    },

    initNotes: () => {
      initPromise ??= (async () => {
        const saved = await load(KEYS.notes, [])
        const { notes, changed } = expireNotes(saved)
        set({ notes, ready: true })
        if (changed) save(KEYS.notes, notes)
        // Si otra pestaña guarda notas, se recargan aquí.
        onExternalChange([KEYS.notes], async () => set({ notes: await load(KEYS.notes, []) }))
      })()
      return initPromise
    },
  }
})
