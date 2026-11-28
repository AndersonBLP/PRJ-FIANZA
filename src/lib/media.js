import localforage from 'localforage'
import { v4 as uuidv4 } from 'uuid'
import { fitWithin } from './saved.js'

// Fotos y audios de "Guardado". Van en una base de datos aparte de la del resto de la app,
// así cargar las notas o el presupuesto nunca tiene que leer archivos pesados.
const store = localforage.createInstance({ name: 'FianzaMedia', storeName: 'files' })

export async function saveMedia(id, blob) {
  await store.setItem(id, blob)
}

export async function loadMedia(id) {
  try {
    return await store.getItem(id)
  } catch (error) {
    console.error('No se pudo leer el archivo', error)
    return null
  }
}

export async function hasMedia(id) {
  return (await store.getItem(id)) !== null
}

export async function deleteMedia(ids) {
  await Promise.all(ids.map((id) => store.removeItem(id).catch(() => {})))
}

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => resolve({ img, url })
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('No pude abrir esa imagen.'))
    }
    img.src = url
  })
}

// Reduce la foto (máx. 1600 px y JPEG) para no llenar el teléfono.
// Se dibuja con <img>, que en Safari también abre las fotos HEIC del iPhone.
export async function compressImage(file) {
  const { img, url } = await loadImage(file)
  try {
    const { width, height } = fitWithin(img.naturalWidth, img.naturalHeight)
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#ffffff' // las PNG transparentes quedan con fondo blanco
    ctx.fillRect(0, 0, width, height)
    ctx.drawImage(img, 0, 0, width, height)
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82))
    if (!blob) throw new Error('No pude preparar esa imagen.')
    return { blob, width, height }
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Prepara un adjunto de foto: comprime, guarda el archivo y devuelve su ficha.
export async function storeImage(file) {
  const { blob, width, height } = await compressImage(file)
  const id = uuidv4()
  await saveMedia(id, blob)
  return { id, type: 'image', mime: blob.type, size: blob.size, width, height }
}

// Guarda un adjunto ya preparado (foto comprimida o audio grabado).
export async function storePrepared({ type, blob, width, height, duration }) {
  const id = uuidv4()
  await saveMedia(id, blob)
  const base = { id, type, mime: blob.type, size: blob.size }
  return type === 'image' ? { ...base, width, height } : { ...base, duration }
}

export async function storeAudio({ blob, duration }) {
  const id = uuidv4()
  await saveMedia(id, blob)
  return { id, type: 'audio', mime: blob.type, size: blob.size, duration }
}

export async function storageUsage() {
  try {
    return (await navigator.storage?.estimate?.())?.usage ?? null
  } catch {
    return null
  }
}
