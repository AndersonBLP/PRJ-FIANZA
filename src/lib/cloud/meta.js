import { stableStringify } from './syncEngine.js'

// El presupuesto y los ajustes compartidos viajan como dos registros ("budget" y "settings").
// Los ajustes de cada dispositivo (ocultar montos, avisos descartados...) NO se sincronizan.
export const SHARED_KEYS = ['budgetCycle', 'payday', 'pinnedCategories', 'reminderHour']

// Fecha para valores que ya existían antes de la nube: cualquier cambio real posterior les gana.
const LEGACY = '2000-01-01T00:00:00.000Z'

// Solo se incluye un registro si el usuario lo cambió alguna vez. Así un dispositivo nuevo,
// con los valores de fábrica, nunca pisa lo que ya está guardado en la nube.
export function metaItems({ budget, settings, defaults }) {
  const items = []

  const budgetAt = settings.budgetUpdatedAt ?? (budget > 0 ? LEGACY : null)
  if (budgetAt) items.push({ id: 'budget', value: budget, updated_at: budgetAt })

  const customized = SHARED_KEYS.some((key) => stableStringify(settings[key]) !== stableStringify(defaults[key]))
  const sharedAt = settings.sharedUpdatedAt ?? (customized ? LEGACY : null)
  if (sharedAt) {
    items.push({ id: 'settings', ...Object.fromEntries(SHARED_KEYS.map((key) => [key, settings[key]])), updated_at: sharedAt })
  }
  return items
}

// Convierte los registros que llegan de la nube en cambios para la app.
export function metaPatch(items) {
  const patch = { settings: {} }
  for (const item of items) {
    if (item.id === 'budget' && Number.isFinite(Number(item.value))) {
      patch.budget = Number(item.value)
      patch.settings.budgetUpdatedAt = item.updated_at
    }
    if (item.id === 'settings') {
      for (const key of SHARED_KEYS) if (item[key] !== undefined) patch.settings[key] = item[key]
      patch.settings.sharedUpdatedAt = item.updated_at
    }
  }
  return patch
}
