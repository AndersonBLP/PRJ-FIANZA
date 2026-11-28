// Convierte archivos (fotos, audios) a texto base64 y de vuelta, para poder
// incluirlos en la copia de seguridad JSON. Funciona en el navegador y en Node.

export async function blobToDataUrl(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

export function dataUrlToBlob(dataUrl) {
  // El tipo puede traer parámetros: "audio/mp4;codecs=opus".
  const match = /^data:([^,]*?)(;base64)?,(.*)$/s.exec(dataUrl ?? '')
  if (!match || !match[2]) throw new Error('Archivo adjunto dañado en la copia.')
  const binary = atob(match[3])
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type: match[1] || 'application/octet-stream' })
}
