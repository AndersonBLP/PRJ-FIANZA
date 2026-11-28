import { create } from 'zustand'
import { KEYS, load, onExternalChange, save } from '../lib/storage.js'
import { createSavedItem, expireSaved } from '../lib/saved.js'
import { deleteMedia } from '../lib/media.js'

let initPromise = null
const nowIso = () => new Date().toISOString()

export const useSaved = create((set, get) => {
  const commit = (items) => {
    set({ items })
    return save(KEYS.saved, items)
  }
  const patch = (id, changes) => commit(get().items.map((i) => (i.id === id ? { ...i, ...changes, updated_at: nowIso() } : i)))

  return {
    ready: false,
    items: [],

    // attachments ya guardados con storeImage/storeAudio.
    addItem: ({ text = '', attachments = [] }) => {
      const item = createSavedItem({ text, attachments })
      commit([item, ...get().items])
      return item
    },
    updateText: (id, text) => patch(id, { text: text.trim() }),
    togglePin: (id) => {
      const item = get().items.find((i) => i.id === id)
      if (item) patch(id, { pinned: !item.pinned })
    },
    // Borrar deja una marca 30 días (para deshacer y para la sincronización futura).
    removeItem: (id) => patch(id, { deleted_at: nowIso() }),
    restoreItem: (id) => patch(id, { deleted_at: null }),
    setItems: (items) => commit(items),

    // Cambios que llegan de la nube (otro dispositivo): se mezclan sin tocar el resto.
    // Devuelve la promesa del guardado: el avance de la sincronización espera a que termine.
    mergeCloud: (upserts, removed) => {
      const byId = new Map(get().items.map((i) => [i.id, i]))
      for (const id of removed) byId.delete(id)
      for (const item of upserts) byId.set(item.id, item)
      return commit([...byId.values()])
    },

    initSaved: () => {
      initPromise ??= (async () => {
        const stored = await load(KEYS.saved, [])
        const { items, removedMediaIds } = expireSaved(stored)
        set({ items, ready: true })
        if (items !== stored) {
          await save(KEYS.saved, items)
          deleteMedia(removedMediaIds)
        }
        onExternalChange([KEYS.saved], async () => set({ items: await load(KEYS.saved, []) }))
      })()
      return initPromise
    },
  }
})
