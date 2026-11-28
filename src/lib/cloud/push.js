// Avisos con la app cerrada (Web Push). La clave pública VAPID viaja en base64url.
export function urlBase64ToUint8Array(base64) {
  const padded = `${base64}${'='.repeat((4 - (base64.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(padded)
  return Uint8Array.from(raw, (char) => char.charCodeAt(0))
}

// Datos de la suscripción que se guardan en la nube para que el servidor pueda avisar.
export function subscriptionRow(subscription, device = '') {
  const json = typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription
  const keys = json.keys ?? {}
  if (!json.endpoint || !keys.p256dh || !keys.auth) throw new Error('Suscripción incompleta')
  return { endpoint: json.endpoint, p256dh: keys.p256dh, auth: keys.auth, device: device.slice(0, 120) || null }
}
