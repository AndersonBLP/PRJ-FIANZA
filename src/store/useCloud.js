import { create } from 'zustand'

// Estado de la cuenta y la sincronización, para mostrarlo en pantalla.
// status: 'off' (nube apagada en desarrollo) | 'loading' | 'signedOut' | 'idle' | 'syncing' | 'offline' | 'error'
export const useCloud = create(() => ({
  status: 'loading',
  user: null,
  lastSyncAt: null,
  error: null,
  mediaTick: 0, // sube cuando llegan fotos o audios nuevos, para que las tarjetas los vuelvan a buscar
  pushState: 'unknown', // 'unknown' | 'on' | 'off' | 'blocked' | 'unsupported'
}))
