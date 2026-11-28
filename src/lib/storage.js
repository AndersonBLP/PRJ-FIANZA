import localforage from 'localforage'

// Configuración única de IndexedDB. Se mantiene el mismo nombre de base de datos
// que usaba la versión anterior para no perder los datos ya guardados.
localforage.config({
  name: 'FianzaApp',
  storeName: 'appData',
})

// Claves de IndexedDB (las cinco primeras son las de la versión anterior).
export const KEYS = {
  transactions: 'offline_transactions',
  debts: 'debts',
  subscriptions: 'subscriptions',
  budget: 'budget',
  settings: 'settings',
  notes: 'notes',
  incomes: 'incomes',
  fixedPayments: 'fixed_payments',
  saved: 'saved',
  cloudState: 'cloud_state', // avance de la sincronización de este dispositivo (no se sincroniza)
}

// Avisa a las otras pestañas (o marcos del simulador) cuando algo cambia, para que
// recarguen ese dato en lugar de pisarlo con una copia vieja.
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('fianza-data') : null

export async function load(key, fallback) {
  try {
    const value = await localforage.getItem(key)
    return value ?? fallback
  } catch (error) {
    console.error(`No se pudo leer "${key}"`, error)
    return fallback
  }
}

export async function save(key, value) {
  try {
    await localforage.setItem(key, value)
    channel?.postMessage({ key })
    return true
  } catch (error) {
    console.error(`No se pudo guardar "${key}"`, error)
    return false
  }
}

// Llama a callback(key) cuando otra pestaña guarda alguna de las claves indicadas.
// Los cambios hechos en esta misma pestaña no se reciben.
export function onExternalChange(keys, callback) {
  if (!channel) return () => {}
  const handler = (event) => {
    if (keys.includes(event.data?.key)) callback(event.data.key)
  }
  channel.addEventListener('message', handler)
  return () => channel.removeEventListener('message', handler)
}

// Ejecuta fn con un candado compartido entre pestañas, para que dos pestañas que abren
// a la vez no procesen lo mismo dos veces (por ejemplo, el cobro de una suscripción).
export function withLock(name, fn) {
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(name, fn)
  }
  return fn()
}

// Pide al navegador que no borre los datos si hay poco espacio o pasa mucho tiempo
// sin abrir la app. Devuelve true si el almacenamiento quedó marcado como persistente.
export async function requestPersistence() {
  try {
    if (!navigator.storage?.persist) return false
    if (await navigator.storage.persisted()) return true
    return await navigator.storage.persist()
  } catch {
    return false
  }
}

export async function isPersisted() {
  try {
    return (await navigator.storage?.persisted?.()) ?? false
  } catch {
    return false
  }
}
