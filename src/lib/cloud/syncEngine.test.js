import test from 'node:test'
import assert from 'node:assert/strict'
import { runSync, emptyState, hashItem, stableStringify } from './syncEngine.js'
import { syncMedia, resetMediaRetries } from './mediaSyncCore.js'

// ---------- Nube simulada: igual que la tabla "records" (gana el updated_at más reciente)
function fakeCloud() {
  const rows = new Map()
  let tick = Date.parse('2030-01-01T00:00:00Z')
  const cloud = {
    rows,
    pushes: 0,
    failPush: false,
    failPull: false,
    async pull(cursor, limit) {
      if (cloud.failPull) throw new Error('sin conexión')
      return [...rows.values()]
        .filter((r) => !cursor || r.server_updated_at > cursor)
        .sort((a, b) => a.server_updated_at.localeCompare(b.server_updated_at))
        .slice(0, limit)
        .map((r) => ({ ...r }))
    },
    async push(batch) {
      if (cloud.failPush) throw new Error('sin conexión')
      cloud.pushes += batch.length
      let applied = 0
      for (const row of batch) {
        const key = `${row.collection}|${row.id}`
        const current = rows.get(key)
        if (current && !(Date.parse(row.updated_at) >= Date.parse(current.updated_at))) continue
        tick += 1
        rows.set(key, { ...row, server_updated_at: new Date(tick).toISOString() })
        applied += 1
      }
      return applied
    },
  }
  return cloud
}

// ---------- Dispositivo simulado con sus propias colecciones y su propio estado
function device(cloud, name = 'dispositivo') {
  const data = { transactions: [], notes: [], saved: [], incomes: [] }
  const dev = {
    name,
    data,
    state: emptyState('yo'),
    clock: '2030-06-01T10:00:00.000Z',
    adapters: Object.fromEntries(
      Object.keys(data).map((collection) => [
        collection,
        {
          get: () => data[collection],
          apply: async (upserts, removed) => {
            const byId = new Map(data[collection].map((item) => [item.id, item]))
            for (const id of removed) byId.delete(id)
            for (const item of upserts) byId.set(item.id, item)
            data[collection] = [...byId.values()]
          },
        },
      ]),
    ),
    async sync(options = {}) {
      const result = await runSync({ adapters: dev.adapters, remote: cloud, state: dev.state, now: () => dev.clock, ...options })
      dev.state = result.state
      return result
    },
    ids: (collection) => data[collection].map((i) => i.id).sort(),
    find: (collection, id) => data[collection].find((i) => i.id === id),
  }
  return dev
}

const note = (id, text, updated_at = '2030-06-01T09:00:00.000Z', extra = {}) => ({ id, text, updated_at, deleted_at: null, ...extra })

test('lo que creas en un dispositivo aparece en el otro, una sola vez', async () => {
  const cloud = fakeCloud()
  const a = device(cloud, 'PC')
  const b = device(cloud, 'iPhone')
  a.data.notes.push(note('n1', 'Pagar luz'))
  a.data.transactions.push({ id: 't1', amount: 450, type: 'expense', date: '2030-06-01', created_at: '2030-06-01T08:00:00Z' })

  const first = await a.sync()
  assert.equal(first.stats.pushed, 2)
  await b.sync()
  assert.deepEqual(b.ids('notes'), ['n1'])
  assert.deepEqual(b.find('transactions', 't1').amount, 450)

  // Sin cambios nuevos, nadie vuelve a subir ni bajar nada (no hay "eco").
  const again = await b.sync()
  assert.equal(again.stats.pushed, 0)
  assert.equal((await a.sync()).stats.pushed, 0)
  assert.equal(cloud.pushes, 2)
})

test('editar en un dispositivo llega al otro', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  a.data.notes.push(note('n1', 'Llamar al banco'))
  await a.sync()
  await b.sync()

  b.clock = '2030-06-01T11:00:00.000Z'
  b.data.notes[0] = note('n1', 'Llamar al banco a las 3', '2030-06-01T11:00:00.000Z')
  await b.sync()
  await a.sync()
  assert.equal(a.find('notes', 'n1').text, 'Llamar al banco a las 3')
})

test('quitar algo de la lista se borra también en el otro dispositivo', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  a.data.transactions.push({ id: 't1', amount: 100, date: '2030-06-01' }, { id: 't2', amount: 200, date: '2030-06-01' })
  await a.sync()
  await b.sync()

  a.clock = '2030-06-01T12:00:00.000Z'
  a.data.transactions = a.data.transactions.filter((t) => t.id !== 't1')
  await a.sync()
  assert.equal(cloud.rows.get('transactions|t1').deleted_at, '2030-06-01T12:00:00.000Z')
  await b.sync()
  assert.deepEqual(b.ids('transactions'), ['t2'])
  // El borrado no rebota de vuelta.
  assert.equal((await b.sync()).stats.pushed, 0)
  assert.equal((await a.sync()).stats.pushed, 0)
})

test('un borrado suave (deleted_at dentro de la nota) viaja como un cambio normal', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  a.data.notes.push(note('n1', 'Idea'))
  await a.sync()
  await b.sync()
  a.data.notes[0] = note('n1', 'Idea', '2030-06-01T10:30:00.000Z', { deleted_at: '2030-06-01T10:30:00.000Z' })
  await a.sync()
  await b.sync()
  assert.equal(b.find('notes', 'n1').deleted_at, '2030-06-01T10:30:00.000Z')
})

test('si editas lo mismo en los dos, gana la edición más reciente (sin importar quién sincroniza primero)', async () => {
  for (const order of ['a-primero', 'b-primero']) {
    const cloud = fakeCloud()
    const a = device(cloud)
    const b = device(cloud)
    a.data.notes.push(note('n1', 'original', '2030-06-01T08:00:00.000Z'))
    await a.sync()
    await b.sync()

    // Los dos cambian sin conexión: B más tarde que A.
    a.data.notes[0] = note('n1', 'edición de A', '2030-06-01T10:00:00.000Z')
    b.data.notes[0] = note('n1', 'edición de B', '2030-06-01T11:00:00.000Z')

    const [first, second] = order === 'a-primero' ? [a, b] : [b, a]
    await first.sync()
    await second.sync()
    await a.sync()
    await b.sync()
    assert.equal(a.find('notes', 'n1').text, 'edición de B', order)
    assert.equal(b.find('notes', 'n1').text, 'edición de B', order)
  }
})

test('borrar y editar a la vez: gana lo más reciente', async () => {
  // B editó DESPUÉS de que A borró: la edición se conserva y vuelve a A.
  let cloud = fakeCloud()
  let a = device(cloud)
  let b = device(cloud)
  a.data.transactions.push({ id: 't1', amount: 100, updated_at: '2030-06-01T08:00:00.000Z' })
  await a.sync()
  await b.sync()
  a.clock = '2030-06-01T10:00:00.000Z'
  a.data.transactions = []
  await a.sync()
  b.clock = '2030-06-01T11:00:00.000Z'
  b.data.transactions[0] = { id: 't1', amount: 150, updated_at: '2030-06-01T11:00:00.000Z' }
  await b.sync()
  await a.sync()
  assert.equal(a.find('transactions', 't1')?.amount, 150)

  // B editó ANTES de que A borrara: el borrado gana.
  cloud = fakeCloud()
  a = device(cloud)
  b = device(cloud)
  a.data.transactions.push({ id: 't1', amount: 100, updated_at: '2030-06-01T08:00:00.000Z' })
  await a.sync()
  await b.sync()
  b.data.transactions[0] = { id: 't1', amount: 150, updated_at: '2030-06-01T09:00:00.000Z' }
  a.clock = '2030-06-01T10:00:00.000Z'
  a.data.transactions = []
  await a.sync()
  b.clock = '2030-06-01T11:00:00.000Z'
  await b.sync()
  assert.deepEqual(b.ids('transactions'), [])
})

test('deshacer un borrado (la fila vuelve a aparecer) se sincroniza', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  const tx = { id: 't1', amount: 100, date: '2030-06-01' }
  a.data.transactions.push(tx)
  await a.sync()
  await b.sync()

  a.clock = '2030-06-01T10:00:00.000Z'
  a.data.transactions = []
  await a.sync()
  await b.sync()
  assert.deepEqual(b.ids('transactions'), [])

  a.clock = '2030-06-01T10:05:00.000Z'
  a.data.transactions = [tx]
  await a.sync()
  await b.sync()
  assert.deepEqual(b.ids('transactions'), ['t1'])
})

test('deshacer un borrado también funciona si lo borrado tenía fecha de edición', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  const item = { id: 'i1', name: 'Sueldo', updated_at: '2030-06-01T08:00:00.000Z' }
  a.data.incomes.push(item)
  await a.sync()
  await b.sync()

  a.clock = '2030-06-01T10:00:00.000Z'
  a.data.incomes = []
  await a.sync()
  await b.sync()
  assert.deepEqual(b.ids('incomes'), [])

  // Se restaura con su fecha de edición vieja (08:00), anterior al borrado (10:00).
  a.clock = '2030-06-01T10:05:00.000Z'
  a.data.incomes = [item]
  await a.sync()
  await b.sync()
  assert.deepEqual(b.ids('incomes'), ['i1'])
})

test('un dispositivo con datos propios no pierde nada al unirse a la nube', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  a.data.notes.push(note('en-la-nube', 'ya estaba en la nube'))
  await a.sync()

  const b = device(cloud) // iPhone con sus propias notas, sin sesión hasta ahora
  b.data.notes.push(note('solo-aqui', 'escrita en el iPhone'))
  await b.sync()
  assert.deepEqual(b.ids('notes'), ['en-la-nube', 'solo-aqui'])
  await a.sync()
  assert.deepEqual(a.ids('notes'), ['en-la-nube', 'solo-aqui'])
})

test('la misma nota en los dos al entrar por primera vez no se duplica ni se pierde', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  const b = device(cloud)
  a.data.notes.push(note('n1', 'igual'))
  b.data.notes.push(note('n1', 'igual'))
  await a.sync()
  await b.sync()
  assert.deepEqual(b.ids('notes'), ['n1'])
  assert.equal(b.data.notes.length, 1)
})

test('baja la nube por páginas cuando hay muchísimos registros', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  for (let i = 0; i < 1234; i += 1) a.data.transactions.push({ id: `t${i}`, amount: i, date: '2030-06-01' })
  await a.sync()
  const b = device(cloud)
  const result = await b.sync({ pageSize: 500 })
  assert.equal(result.stats.pulled, 1234)
  assert.equal(b.data.transactions.length, 1234)
})

test('si falla la subida no se pierde nada y se reintenta', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  a.data.notes.push(note('n1', 'uno'), note('n2', 'dos'))
  cloud.failPush = true
  const failed = await a.sync()
  assert.ok(failed.error)
  assert.equal(failed.stats.pushed, 0)
  assert.equal(a.data.notes.length, 2)

  cloud.failPush = false
  const retried = await a.sync()
  assert.equal(retried.error, null)
  assert.equal(retried.stats.pushed, 2)
})

test('un lote que falla no marca como subido lo que no se subió', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  for (let i = 0; i < 5; i += 1) a.data.notes.push(note(`n${i}`, `nota ${i}`))
  let calls = 0
  const push = cloud.push
  cloud.push = async (batch) => {
    calls += 1
    if (calls === 2) throw new Error('se cortó')
    return push(batch)
  }
  const first = await a.sync({ batchSize: 2 })
  assert.ok(first.error)
  assert.equal(first.stats.pushed, 2)
  cloud.push = push
  const second = await a.sync({ batchSize: 2 })
  assert.equal(second.stats.pushed, 3)
  assert.equal(cloud.rows.size, 5)
})

test('si falla la bajada, no se toca nada local', async () => {
  const cloud = fakeCloud()
  const a = device(cloud)
  a.data.notes.push(note('n1', 'uno'))
  cloud.failPull = true
  await assert.rejects(a.sync(), /sin conexión/)
  assert.equal(a.state.cursor, null)
  assert.equal(a.data.notes.length, 1)
})

test('la huella no depende del orden de las claves', () => {
  assert.equal(hashItem({ a: 1, b: { c: 2, d: 3 } }), hashItem({ b: { d: 3, c: 2 }, a: 1 }))
  assert.notEqual(hashItem({ a: 1 }), hashItem({ a: 2 }))
  assert.equal(stableStringify({ b: undefined, a: 1 }), '{"a":1}')
})

// ---------- Fotos y audios
function fakeMediaDevice(files = {}) {
  const store = new Map(Object.entries(files))
  return {
    store,
    media: {
      has: async (id) => store.has(id),
      load: async (id) => store.get(id),
      save: async (id, blob) => void store.set(id, blob),
    },
  }
}
function fakeBucket(initial = {}) {
  const files = new Map(Object.entries(initial))
  return { files, uploads: 0, api: null }
}
function bucketApi(bucket) {
  return {
    upload: async (id, blob) => {
      bucket.uploads += 1
      bucket.files.set(id, blob)
    },
    download: async (id) => bucket.files.get(id) ?? null,
  }
}
const saved = (...ids) => [{ id: 's1', deleted_at: null, attachments: ids.map((id) => ({ id })) }]

test('fotos y audios: se suben desde donde se crearon y se bajan en el otro dispositivo', async () => {
  resetMediaRetries()
  const bucket = fakeBucket()
  const api = bucketApi(bucket)
  const pc = fakeMediaDevice({ foto1: 'FOTO', voz1: 'VOZ' })
  const iphone = fakeMediaDevice()
  const pcState = { uploaded: {} }
  const phoneState = { uploaded: {} }

  const up = await syncMedia({ savedItems: saved('foto1', 'voz1'), state: pcState, media: pc.media, api })
  assert.deepEqual([up.uploaded, up.downloaded], [2, 0])

  const down = await syncMedia({ savedItems: saved('foto1', 'voz1'), state: phoneState, media: iphone.media, api })
  assert.deepEqual([down.uploaded, down.downloaded], [0, 2])
  assert.equal(iphone.store.get('foto1'), 'FOTO')

  // Lo bajado no se vuelve a subir; lo ya subido no se repite.
  await syncMedia({ savedItems: saved('foto1', 'voz1'), state: phoneState, media: iphone.media, api })
  await syncMedia({ savedItems: saved('foto1', 'voz1'), state: pcState, media: pc.media, api })
  assert.equal(bucket.uploads, 2)
})

test('un archivo que el otro dispositivo aún no subió se espera sin insistir', async () => {
  resetMediaRetries()
  const bucket = fakeBucket()
  const device = fakeMediaDevice()
  const state = { uploaded: {} }
  const api = bucketApi(bucket)
  let downloads = 0
  const counting = { ...api, download: async (id) => { downloads += 1; return api.download(id) } }

  await syncMedia({ savedItems: saved('tarde'), state, media: device.media, api: counting, now: 1_000 })
  await syncMedia({ savedItems: saved('tarde'), state, media: device.media, api: counting, now: 5_000 })
  assert.equal(downloads, 1, 'no vuelve a intentar enseguida')

  bucket.files.set('tarde', 'YA-LLEGÓ')
  await syncMedia({ savedItems: saved('tarde'), state, media: device.media, api: counting, now: 100_000 })
  assert.equal(device.store.get('tarde'), 'YA-LLEGÓ')
})

test('las notas borradas no mueven archivos y un error no frena el resto', async () => {
  resetMediaRetries()
  const bucket = fakeBucket()
  const pc = fakeMediaDevice({ buena: 'A', rota: 'B' })
  const state = { uploaded: {} }
  const api = bucketApi(bucket)
  const flaky = { ...api, upload: async (id, blob) => { if (id === 'rota') throw new Error('red'); return api.upload(id, blob) } }
  const items = [
    { id: 's1', deleted_at: null, attachments: [{ id: 'buena' }, { id: 'rota' }] },
    { id: 's2', deleted_at: '2030-01-01', attachments: [{ id: 'borrada' }] },
  ]
  const originalError = console.error
  console.error = () => {}
  const result = await syncMedia({ savedItems: items, state, media: pc.media, api: flaky })
  console.error = originalError
  assert.deepEqual([result.uploaded, result.errors], [1, 1])
  assert.equal(state.uploaded.buena, true)
  assert.equal(state.uploaded.rota, undefined)
  assert.equal(bucket.files.has('borrada'), false)
})
