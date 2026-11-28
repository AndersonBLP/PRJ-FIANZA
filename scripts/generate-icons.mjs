// Genera los íconos PNG de la app sin dependencias (solo zlib de Node).
// Uso: node scripts/generate-icons.mjs
import { deflateSync, crc32 } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

const BACKGROUND = [27, 24, 21] // #1b1815
const RING = [143, 184, 154] // salvia suave
const DOT = [227, 177, 92] // ámbar suave

const mix = (from, to, t) => from.map((c, i) => Math.round(c + (to[i] - c) * t))
const clamp = (v) => Math.min(1, Math.max(0, v))

function pixel(x, y, size) {
  const cx = size / 2
  const cy = size / 2
  const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
  const ringRadius = size * 0.27
  const ringHalf = size * 0.04
  const dotRadius = size * 0.09
  // Todo el dibujo cae dentro del 40% central, la zona segura de los íconos "maskable".
  const ringCover = clamp(ringHalf + 0.5 - Math.abs(d - ringRadius))
  const dotCover = clamp(dotRadius + 0.5 - d)
  return mix(mix(BACKGROUND, RING, ringCover), DOT, dotCover)
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data])
  const out = Buffer.alloc(body.length + 8)
  out.writeUInt32BE(data.length, 0)
  body.copy(out, 4)
  out.writeUInt32BE(crc32(body), body.length + 4)
  return out
}

function png(size) {
  const rows = Buffer.alloc((size * 3 + 1) * size)
  for (let y = 0; y < size; y += 1) {
    const offset = y * (size * 3 + 1)
    rows[offset] = 0
    for (let x = 0; x < size; x += 1) {
      const [r, g, b] = pixel(x, y, size)
      rows[offset + 1 + x * 3] = r
      rows[offset + 2 + x * 3] = g
      rows[offset + 3 + x * 3] = b
    }
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // bits por canal
  header[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(join(root, 'icons'), { recursive: true })
const files = {
  'icons/icon-192.png': 192,
  'icons/icon-512.png': 512,
  'icons/icon-maskable-512.png': 512,
  'apple-touch-icon.png': 180,
}
for (const [name, size] of Object.entries(files)) {
  writeFileSync(join(root, name), png(size))
  console.log(`public/${name} (${size}x${size})`)
}
