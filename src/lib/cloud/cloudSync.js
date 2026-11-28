// Conecta la app con Supabase: inicio de sesión con código, sincronización de datos y de
// fotos/audios, avisos con la app cerrada y un diagnóstico de un toque.
// La lógica delicada vive en syncEngine.js y mediaSyncCore.js (con pruebas); aquí solo se conecta.
import { supabase, cloudEnabled, vapidPublicKey } from './client.js'
import { runSync, emptyState } from './syncEngine.js'
import { syncMedia } from './mediaSyncCore.js'
import { makeMediaApi, makeRemote } from './remote.js'
import { metaItems, metaPatch } from './meta.js'
import { friendlyError, isNetworkError } from './errors.js'
import { subscriptionRow, urlBase64ToUint8Array } from './push.js'
import { KEYS, load, save, withLock } from '../storage.js'
import { hasMedia, loadMedia, saveMedia } from '../media.js'
import { requestPermission } from '../notify.js'
import { DEFAULT_SETTINGS, useStore } from '../../store/useStore.js'
import { useNotes } from '../../store/useNotes.js'
import { useSaved } from '../../store/useSaved.js'
import { useCloud } from '../../store/useCloud.js'

const DEBOUNCE_MS = 2500
const POLL_MS = 45_000
const set = (patch) => useCloud.setState(patch)

// ---------- Colecciones de la app <-> motor de sincronización
function listAdapter(name) {
  return {
    get: () => useStore.getState()[name],
    apply: (upserts, removed) => useStore.getState().mergeCloud(name, upserts, removed),
  }
}

const adapters = {
  transactions: listAdapter('transactions'),
  debts: listAdapter('debts'),
  subscriptions: listAdapter('subscriptions'),
  incomes: listAdapter('incomes'),
  fixed_payments: listAdapter('fixedPayments'),
  notes: {
    get: () => useNotes.getState().notes,
    apply: (upserts, removed) => useNotes.getState().mergeCloud(upserts, removed),
  },
  saved: {
    get: () => useSaved.getState().items,
    apply: (upserts, removed) => useSaved.getState().mergeCloud(upserts, removed),
  },
  meta: {
    get: () => {
      const { budget, settings } = useStore.getState()
      return metaItems({ budget, settings, defaults: DEFAULT_SETTINGS })
    },
    apply: (upserts) => useStore.getState().applyCloudMeta(metaPatch(upserts)),
  },
}

const localMedia = { has: hasMedia, load: loadMedia, save: saveMedia }

// ---------- Sincronizar
let running = null
let queued = false
let timer = null

async function syncOnce() {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) return

  await withLock('fianza-cloud-sync', async () => {
    let state = await load(KEYS.cloudState, null)
    if (!state || state.userId !== user.id) state = emptyState(user.id)

    const result = await runSync({ adapters, remote: makeRemote(supabase), state })
    state = result.state

    // Fotos y audios de Guardado (después de los datos, para saber cuáles hacen falta).
    let downloaded = 0
    try {
      const media = await syncMedia({
        savedItems: useSaved.getState().items,
        state,
        media: localMedia,
        api: makeMediaApi(supabase, user.id),
      })
      downloaded = media.downloaded
    } catch (error) {
      result.error ??= error
    }

    if (!result.error) state.lastSyncAt = new Date().toISOString()
    await save(KEYS.cloudState, state)
    if (downloaded > 0) set({ mediaTick: useCloud.getState().mediaTick + 1 })
    set({ lastSyncAt: state.lastSyncAt ?? null })
    if (result.error) throw result.error
  })
}

export function syncNow() {
  if (!cloudEnabled) return Promise.resolve()
  if (running) {
    queued = true
    return running
  }
  const { user } = useCloud.getState()
  if (!user) return Promise.resolve()
  set({ status: 'syncing', error: null })
  running = syncOnce()
    .then(() => set({ status: 'idle', error: null }))
    .catch((error) => {
      console.error('Sincronización', error)
      set({ status: isNetworkError(error) || !navigator.onLine ? 'offline' : 'error', error: friendlyError(error) })
    })
    .finally(() => {
      running = null
      if (queued) {
        queued = false
        scheduleSync(500)
      }
    })
  return running
}

export function scheduleSync(delay = DEBOUNCE_MS) {
  if (!cloudEnabled || !useCloud.getState().user) return
  clearTimeout(timer)
  timer = setTimeout(syncNow, delay)
}

// ---------- Sesión
export async function sendCode(email) {
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: true } })
  if (error) throw new Error(friendlyError(error))
}

export async function verifyCode(email, code) {
  const { error } = await supabase.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: code.replace(/\s+/g, ''),
    type: 'email',
  })
  if (error) throw new Error(friendlyError(error))
}

export async function signOut() {
  await disablePush().catch(() => {})
  await supabase.auth.signOut()
  clearTimeout(timer)
  set({ user: null, status: 'signedOut', error: null, pushState: 'off' })
}

// ---------- Avisos con la app cerrada
function pushSupported() {
  return typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
}

async function currentRegistration() {
  const registration = await navigator.serviceWorker.getRegistration()
  if (!registration) throw new Error('Los avisos con la app cerrada funcionan en la versión publicada, no en desarrollo.')
  return registration
}

export async function refreshPushState() {
  if (!pushSupported()) return set({ pushState: 'unsupported' })
  if (Notification.permission === 'denied') return set({ pushState: 'blocked' })
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    return set({ pushState: subscription && useStore.getState().settings.pushOptIn ? 'on' : 'off' })
  } catch {
    return set({ pushState: 'off' })
  }
}

async function uploadSubscription(subscription) {
  const { error } = await supabase
    .from('push_subscriptions')
    .upsert(subscriptionRow(subscription, navigator.userAgent), { onConflict: 'endpoint' })
  if (error) throw error
}

// Se llama desde un toque del usuario (iPhone lo exige).
export async function enablePush() {
  if (!pushSupported()) throw new Error('Este dispositivo no permite avisos con la app cerrada. En iPhone, abre Fianza desde el ícono de tu pantalla de inicio.')
  if (!vapidPublicKey) throw new Error('Falta la clave de avisos (VITE_VAPID_PUBLIC_KEY) en Vercel.')
  const permission = await requestPermission()
  if (permission !== 'granted') {
    set({ pushState: permission === 'denied' ? 'blocked' : 'off' })
    throw new Error('Sin permiso para avisar. Puedes activarlo en los ajustes del navegador o del sistema.')
  }
  const registration = await currentRegistration()
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) }))
  await uploadSubscription(subscription)
  useStore.getState().updateSettings({ pushOptIn: true })
  set({ pushState: 'on' })
}

export async function disablePush() {
  const registration = pushSupported() ? await navigator.serviceWorker.getRegistration() : null
  const subscription = await registration?.pushManager.getSubscription()
  if (subscription) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', subscription.endpoint)
    await subscription.unsubscribe()
  }
  useStore.getState().updateSettings({ pushOptIn: false })
  set({ pushState: 'off' })
}

// Si este dispositivo quiere avisos, se confirma que la nube conoce su suscripción actual.
async function ensurePush() {
  if (!pushSupported() || !useStore.getState().settings.pushOptIn || Notification.permission !== 'granted') return
  try {
    const registration = await navigator.serviceWorker.getRegistration()
    if (!registration) return
    const subscription =
      (await registration.pushManager.getSubscription()) ??
      (vapidPublicKey
        ? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) })
        : null)
    if (subscription) await uploadSubscription(subscription)
  } catch (error) {
    console.error('Avisos', error)
  }
}

// ---------- Diagnóstico de un toque
export async function runCloudDiagnostics() {
  const steps = []
  const add = (name, ok, detail = '') => steps.push({ name, ok, detail })
  const url = import.meta.env.VITE_SUPABASE_URL

  const { data: userData, error: userError } = await supabase.auth.getUser()
  const user = userData?.user
  add('Sesión', Boolean(user), user ? user.email : friendlyError(userError))
  if (!user) return steps

  const probe = { collection: 'meta', id: 'diagnostico', data: { id: 'diagnostico' }, updated_at: new Date().toISOString(), deleted_at: null }
  try {
    const { error } = await supabase.rpc('push_records', { payload: [probe] })
    if (error) throw error
    const { data, error: readError } = await supabase.from('records').select('id').eq('collection', 'meta').eq('id', 'diagnostico')
    if (readError) throw readError
    await supabase.from('records').delete().eq('collection', 'meta').eq('id', 'diagnostico')
    add('Guardar y leer datos', data?.length === 1, data?.length === 1 ? '' : 'Se guardó pero no se pudo leer de vuelta')
  } catch (error) {
    add('Guardar y leer datos', false, error?.message ?? String(error))
  }

  try {
    const bucket = supabase.storage.from('media')
    const mine = `${user.id}/diagnostico`
    const body = new Blob(['hola'], { type: 'text/plain' })
    const up = await bucket.upload(mine, body, { upsert: true })
    if (up.error) throw up.error
    const down = await bucket.download(mine)
    if (down.error) throw down.error
    await bucket.remove([mine])
    add('Fotos y audios (tu carpeta)', true)
    // La carpeta de otra persona debe estar prohibida.
    const other = await bucket.upload('00000000-0000-0000-0000-000000000000/diagnostico', body, { upsert: true })
    add('Carpeta ajena bloqueada', Boolean(other.error), other.error ? '' : 'Esto no debería ser posible')
    if (!other.error) await bucket.remove(['00000000-0000-0000-0000-000000000000/diagnostico'])
  } catch (error) {
    add('Fotos y audios (tu carpeta)', false, error?.message ?? String(error))
  }

  try {
    const { error } = await supabase.from('push_subscriptions').select('id').limit(1)
    add('Tabla de dispositivos', !error, error?.message ?? '')
  } catch (error) {
    add('Tabla de dispositivos', false, error?.message ?? String(error))
  }

  try {
    const response = await fetch(`${url}/functions/v1/send-reminders`, {
      method: 'POST',
      headers: { apikey: import.meta.env.VITE_SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: '{}',
    })
    const text = await response.text()
    const deployed = response.status === 401 && /No autorizado/.test(text)
    add(
      'Función de avisos',
      deployed,
      deployed ? 'publicada y protegida' : response.status === 404 ? 'todavía no está publicada (paso D)' : `respondió ${response.status}: ${text.slice(0, 80)}`,
    )
  } catch (error) {
    add('Función de avisos', false, error?.message ?? String(error))
  }

  add('Clave de avisos en esta app', Boolean(vapidPublicKey), vapidPublicKey ? '' : 'falta VITE_VAPID_PUBLIC_KEY en Vercel')
  return steps
}

// ---------- Arranque
let started = false

export async function initCloud() {
  if (started) return
  started = true
  if (!cloudEnabled) {
    set({ status: 'off' })
    return
  }

  const apply = (session) => {
    const user = session?.user ?? null
    const previous = useCloud.getState().user
    set({ user: user ? { id: user.id, email: user.email } : null })
    if (!user) {
      set({ status: 'signedOut' })
    } else if (previous?.id !== user.id) {
      set({ status: 'idle' })
      syncNow().then(ensurePush)
    }
  }

  const { data } = await supabase.auth.getSession()
  const saved = await load(KEYS.cloudState, null)
  set({ lastSyncAt: saved?.lastSyncAt ?? null })
  apply(data.session)
  supabase.auth.onAuthStateChange((_event, session) => apply(session))

  // Cualquier cambio local se sube a los pocos segundos.
  for (const store of [useStore, useNotes, useSaved]) store.subscribe(() => scheduleSync())
  // Y los cambios del otro dispositivo se buscan al volver a la app, al recuperar internet y cada rato.
  const refresh = () => document.visibilityState === 'visible' && syncNow()
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('online', () => syncNow())
  setInterval(refresh, POLL_MS)
  refreshPushState()
}
