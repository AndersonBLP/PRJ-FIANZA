import { normalize } from './text.js'
import { PLATFORM_PATHS } from './platformIcons.js'

// Plataformas para el apartado de Suscripciones. Las que no tienen logo en Simple Icons
// se muestran con sus iniciales. "category" es la categoría con que se registra el cobro.
export const PLATFORMS = [
  { id: 'netflix', name: 'Netflix' },
  { id: 'spotify', name: 'Spotify' },
  { id: 'youtube', name: 'YouTube Premium', match: 'youtube' },
  { id: 'disney', name: 'Disney+', initials: 'D+', match: 'disney' },
  { id: 'max', name: 'Max', match: 'hbo|max' },
  { id: 'prime', name: 'Prime Video', initials: 'P', match: 'prime|amazon' },
  { id: 'appletv', name: 'Apple TV+', match: 'apple tv' },
  { id: 'applemusic', name: 'Apple Music', match: 'apple music' },
  { id: 'icloud', name: 'iCloud' },
  { id: 'google', name: 'Google One', match: 'google|gmail|google one|drive' },
  { id: 'claude', name: 'Claude' },
  { id: 'chatgpt', name: 'ChatGPT', initials: 'AI', match: 'chatgpt|openai' },
  { id: 'smartfit', name: 'SmartFit', initials: 'SF', category: 'gym', match: 'smartfit|smart fit' },
  { id: 'playstation', name: 'PlayStation Plus', match: 'playstation|ps plus' },
  { id: 'xbox', name: 'Xbox Game Pass', initials: 'X', match: 'xbox|game pass' },
  { id: 'microsoft', name: 'Microsoft 365', initials: 'M', match: 'microsoft|office' },
  { id: 'paramount', name: 'Paramount+', match: 'paramount' },
  { id: 'crunchyroll', name: 'Crunchyroll' },
  { id: 'duolingo', name: 'Duolingo' },
  { id: 'canva', name: 'Canva', initials: 'C' },
  { id: 'otra', name: 'Otra' },
]

export function platformById(id) {
  return PLATFORMS.find((p) => p.id === id) ?? null
}

// Plataforma de una suscripción guardada. Las de la versión anterior no tienen
// "platform", así que se busca por el nombre ("Netflix" -> Netflix).
export function platformOf(subscription) {
  if (subscription?.platform && subscription.platform !== 'otra') return platformById(subscription.platform)
  const name = normalize(subscription?.name)
  return (
    PLATFORMS.find((p) => p.id !== 'otra' && new RegExp(`\\b(?:${p.match ?? normalize(p.name)})\\b`).test(name)) ?? null
  )
}

export function platformCategory(platformId) {
  return platformById(platformId)?.category ?? 'suscripciones'
}

// Datos para dibujar el ícono: trazado SVG del logo o iniciales.
export function platformIcon(subscriptionOrPlatform) {
  const platform = subscriptionOrPlatform?.id && PLATFORMS.includes(subscriptionOrPlatform)
    ? subscriptionOrPlatform
    : platformOf(subscriptionOrPlatform)
  if (platform && PLATFORM_PATHS[platform.id]) return { path: PLATFORM_PATHS[platform.id] }
  if (platform?.initials) return { initials: platform.initials }
  const name = (subscriptionOrPlatform?.name ?? '').trim()
  return { initials: name ? name.charAt(0).toUpperCase() : '+' }
}
