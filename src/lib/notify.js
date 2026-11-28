export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

// 'granted' | 'denied' | 'default' | 'unsupported'
export function permissionState() {
  return notificationsSupported() ? Notification.permission : 'unsupported'
}

export function isIOS() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1)
}

export function isStandalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone === true
}

// Debe llamarse desde un clic del usuario (iOS no permite pedirlo de otra forma).
export async function requestPermission() {
  if (!notificationsSupported()) return 'unsupported'
  return Notification.requestPermission()
}

// En Android y iOS las notificaciones deben salir por el service worker;
// en escritorio sin service worker (modo desarrollo) se usa el constructor.
export async function showSystemNotification({ title, body, tag }) {
  if (permissionState() !== 'granted') return false
  const options = { body, tag, icon: '/icons/icon-192.png', data: { url: '/' } }
  try {
    const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : null
    if (registration) {
      await registration.showNotification(title, options)
    } else {
      new Notification(title, options)
    }
    return true
  } catch (error) {
    console.error('No se pudo mostrar la notificación', error)
    return false
  }
}
