import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? ''

// La nube se usa solo en la versión publicada. En desarrollo (y en el simulador) queda apagada
// para que los datos de ejemplo nunca lleguen a tu cuenta real. Para probarla en desarrollo:
// VITE_CLOUD_IN_DEV=1 en el .env.
export const cloudEnabled =
  Boolean(url && key) && (import.meta.env.PROD || import.meta.env.VITE_CLOUD_IN_DEV === '1')

export const supabase = cloudEnabled
  ? createClient(url, key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // El inicio de sesión es con código, no con enlace: no hay nada que leer en la dirección.
        detectSessionInUrl: false,
        storageKey: 'fianza-auth',
      },
    })
  : null
