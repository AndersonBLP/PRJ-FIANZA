import test from 'node:test'
import assert from 'node:assert/strict'
import {
  createSavedItem, itemKind, sortSaved, matchesQuery, filterSaved, expireSaved, fitWithin, formatDuration, pickAudioMime, formatBytes,
} from './saved.js'
import { blobToDataUrl, dataUrlToBlob } from './dataUrl.js'
import { buildBackup, parseBackup, mergeBackup } from './backup.js'

const NOW = new Date(2025, 10, 27, 15)
const at = (days) => new Date(NOW.getTime() - days * 86_400_000).toISOString()
const item = (overrides) => ({ ...createSavedItem({ text: 'x' }, NOW), ...overrides })

test('crear: el texto se limpia y empieza sin fijar', () => {
  const saved = createSavedItem({ text: '  Talla de Leo: 32  ' }, NOW)
  assert.equal(saved.text, 'Talla de Leo: 32')
  assert.equal(saved.pinned, false)
  assert.equal(saved.deleted_at, null)
})

test('tipo según lo que tenga: voz, foto o solo texto', () => {
  assert.equal(itemKind(item({ attachments: [] })), 'text')
  assert.equal(itemKind(item({ attachments: [{ type: 'image' }] })), 'image')
  assert.equal(itemKind(item({ attachments: [{ type: 'image' }, { type: 'audio' }] })), 'audio')
})

test('fijadas primero y después lo más nuevo', () => {
  const list = sortSaved([
    item({ id: 'vieja', created_at: at(5) }),
    item({ id: 'nueva', created_at: at(1) }),
    item({ id: 'fijada', created_at: at(9), pinned: true }),
  ])
  assert.deepEqual(list.map((i) => i.id), ['fijada', 'nueva', 'vieja'])
})

test('búsqueda sin tildes, por varias palabras y por tipo de adjunto', () => {
  const receta = item({ text: 'Receta del moro de guandules de mamá' })
  assert.equal(matchesQuery(receta, 'MAMA guandul'), true)
  assert.equal(matchesQuery(receta, 'arroz'), false)
  assert.equal(matchesQuery(receta, ''), true)
  const foto = item({ text: '', attachments: [{ type: 'image' }] })
  assert.equal(matchesQuery(foto, 'foto'), true)
  assert.equal(matchesQuery(item({ text: '', attachments: [{ type: 'audio' }] }), 'nota de voz'), true)
})

test('filtrar por tipo y sin mostrar borrados', () => {
  const list = [
    item({ id: 't', text: 'wifi casa' }),
    item({ id: 'i', text: 'parqueo', attachments: [{ type: 'image' }] }),
    item({ id: 'b', text: 'borrado', deleted_at: at(1) }),
  ]
  assert.deepEqual(filterSaved(list).map((i) => i.id).sort(), ['i', 't'])
  assert.deepEqual(filterSaved(list, { kind: 'image' }).map((i) => i.id), ['i'])
  assert.deepEqual(filterSaved(list, { query: 'wifi' }).map((i) => i.id), ['t'])
})

test('los borrados de hace más de 30 días se eliminan con sus archivos', () => {
  const list = [
    item({ id: 'reciente', deleted_at: at(5), attachments: [{ id: 'm1', type: 'image' }] }),
    item({ id: 'viejo', deleted_at: at(31), attachments: [{ id: 'm2', type: 'image' }, { id: 'm3', type: 'audio' }] }),
    item({ id: 'vivo' }),
  ]
  const { items, removedMediaIds } = expireSaved(list, NOW)
  assert.deepEqual(items.map((i) => i.id), ['reciente', 'vivo'])
  assert.deepEqual(removedMediaIds, ['m2', 'm3'])
  const same = [item({ id: 'a' })]
  assert.equal(expireSaved(same, NOW).items, same)
})

test('tamaño de foto: el lado largo queda en 1600 como máximo', () => {
  assert.deepEqual(fitWithin(4032, 3024), { width: 1600, height: 1200 })
  assert.deepEqual(fitWithin(3024, 4032), { width: 1200, height: 1600 })
  assert.deepEqual(fitWithin(800, 600), { width: 800, height: 600 })
})

test('duración, peso y formato de audio', () => {
  assert.equal(formatDuration(0), '0:00')
  assert.equal(formatDuration(65.4), '1:05')
  assert.equal(formatDuration(180), '3:00')
  assert.equal(formatBytes(0), '0 MB')
  assert.equal(formatBytes(300 * 1024), '300 KB')
  assert.equal(formatBytes(12.4 * 1024 * 1024), '12 MB')
  assert.equal(pickAudioMime((t) => t === 'audio/webm;codecs=opus' || t === 'audio/mp4'), 'audio/mp4')
  assert.equal(pickAudioMime((t) => t.startsWith('audio/webm')), 'audio/webm;codecs=opus')
  assert.equal(pickAudioMime(() => false), '')
})

test('archivos a texto y de vuelta, sin perder bytes', async () => {
  const bytes = new Uint8Array(70_000).map((_, i) => i % 256)
  const blob = new Blob([bytes], { type: 'image/jpeg' })
  const url = await blobToDataUrl(blob)
  assert.ok(url.startsWith('data:image/jpeg;base64,'))
  const back = dataUrlToBlob(url)
  assert.equal(back.type, 'image/jpeg')
  assert.deepEqual(new Uint8Array(await back.arrayBuffer()), bytes)
  assert.throws(() => dataUrlToBlob('no es un archivo'), /dañado/)
})

test('audio con parámetros en el tipo (así graba Chrome) va y vuelve', async () => {
  const audio = new Blob([new Uint8Array([1, 2, 3, 250])], { type: 'audio/mp4;codecs=opus' })
  const url = await blobToDataUrl(audio)
  assert.ok(url.startsWith('data:audio/mp4;codecs=opus;base64,'))
  const back = dataUrlToBlob(url)
  assert.equal(back.type, 'audio/mp4;codecs=opus')
  assert.deepEqual([...new Uint8Array(await back.arrayBuffer())], [1, 2, 3, 250])
})

test('la copia incluye Guardado y sus archivos', async () => {
  const saved = [item({ id: 's1', text: 'Receta', attachments: [{ id: 'm1', type: 'image', mime: 'image/jpeg' }] })]
  const media = { m1: await blobToDataUrl(new Blob(['hola'], { type: 'image/jpeg' })), roto: 'nada' }
  const backup = buildBackup({ transactions: [], debts: [], subscriptions: [], notes: [], saved, media, budget: 0, settings: {} })
  const parsed = parseBackup(JSON.stringify(backup))
  assert.deepEqual(parsed.saved.map((i) => i.id), ['s1'])
  assert.deepEqual(Object.keys(parsed.media), ['m1'])
  const { data } = mergeBackup({ transactions: [], debts: [], subscriptions: [], notes: [], saved: [], budget: 0 }, parsed)
  assert.equal(data.saved.length, 1)
  // Las copias viejas (sin Guardado) siguen funcionando.
  const old = parseBackup(JSON.stringify({ app: 'fianza', version: 1, data: { notes: [] } }))
  assert.deepEqual(old.saved, [])
  assert.deepEqual(old.media, {})
})
