import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createSession } from '../src/application/session.ts'
import { deserialize } from '../src/application/exchange/codec.ts'
import { limits } from '../src/application/exchange/format.ts'
import { createDownloads, readBytes } from '../src/infrastructure/browser/files.ts'
import { origin, profile, session } from './helpers/chrome.mjs'

const template = JSON.parse(readFileSync(new URL('./fixtures/exchange/full.json', import.meta.url))).records[0]
template.character.identity.name = '../Privado 🐍'
Object.assign(template.character.inventory[0], { quantity: 0, equippedQuantity: 0 })
const fixed = '2026-12-29T18:30:12.000Z'
const clock = () => new Date(fixed)
const idle = () => 'idle'
const one = (id = 'A', revision = 4) => ({ kind: 'character', id, revision })
const all = (...ids) => ({ kind: 'collection', expected: ids.map(id => one(id)) })
const edit = { type: 'SET_HEALTH', value: 1 }
const decode = file => deserialize(file.bytes()).document
const gate = () => Promise.withResolvers()

function record(id) {
  const row = structuredClone(template)
  row.character.id = id
  return row
}

async function setup(selected = 'A') {
  const db = { active: selected, rows: [record('B'), record('A')], writes: 0, reads: 0 }
  const active = () => db.rows.find(row => row.character.id === db.active) ?? null
  const s = createSession(async () => {
    await db.loading?.()
    return structuredClone(active())
  }, async (character, revision) => {
    await db.saving?.()
    db.writes++
    Object.assign(active(), { character, revision: revision + 1, updatedAt: fixed })
    return structuredClone(active())
  })
  const port = {
    async capture(id) {
      db.reads++
      await db.before?.()
      const records = db.rows.filter(row => id === null || row.character.id === id)
      const cut = structuredClone({ records, active: active() })
      await db.after?.()
      return cut
    },
  }
  await s.start()
  const prepare = s.exporter(port, () => db.guard ?? 'idle', clock)
  return { db, s, prepare, port }
}

for (const target of [one(), one('B'), all('B', 'A')]) {
  test('032 · drenaje y copia íntegra ' + JSON.stringify(target), async () => {
    const { db, s, prepare } = await setup()
    s.dispatch(edit)
    const file = await prepare(target)
    assert.equal(db.writes, 1)
    assert.equal(db.rows[1].revision, 5)
    assert.equal(db.rows[1].character.resources.health.current, 1)
    const expected = target.kind === 'collection' ? db.rows.toReversed() :
      db.rows.filter(row => row.character.id === target.id)
    assert.deepEqual(decode(file), { format: 'uroboros', formatVersion: 1, app: 'uroboros-character',
      exportedAt: fixed, kind: target.kind, records: expected })
    const before = file.bytes()
    file.bytes().fill(0)
    db.rows[0].character.money++
    assert.deepEqual(file.bytes(), before)
    assert.equal(db.active, 'A')
  })
}

test('033 · termina escritura en curso y guarda la edición posterior una sola vez', async () => {
  const { db, s, prepare } = await setup()
  const wait = gate()
  db.saving = () => wait.promise
  s.dispatch(edit)
  const first = s.flush()
  s.dispatch({ ...edit, value: 2 })
  const pending = prepare(one())
  await assert.rejects(prepare(one()), { code: 'BUSY' })
  assert.equal(await s.select('B', assert.fail), false)
  assert.equal(s.captureCreation('C', {}), undefined)
  assert.equal(db.reads, 0)
  wait.resolve()
  await first
  const [row] = decode(await pending).records
  assert.equal(row.revision, 6)
  assert.equal(row.character.resources.health.current, 2)
  assert.equal(db.writes, 2)
  assert.ok(s.captureCreation('C', {}))
})

for (const code of ['STORAGE_ERROR', 'REVISION_CONFLICT', 'INVALID_STATE']) {
  test('093 · error de guardado ' + code, async () => {
    const { db, s, prepare } = await setup()
    db.saving = () => { throw { code, cause: 'privado' } }
    s.dispatch(edit)
    await assert.rejects(prepare(one('B')), { code: code === 'STORAGE_ERROR' ? 'ER07-16' : 'ER07-17' })
    assert.equal(s.hasChanges(), true)
    assert.equal(db.reads, 0)
    assert.equal(db.writes, 0)
    assert.equal(s.snapshot().character.resources.health.current, 1)
  })
}

for (const guard of ['open', 'uncertain', 'unknown']) {
  test('creación o recuperación ' + guard, async () => {
    const { db, prepare } = await setup()
    db.guard = guard
    await assert.rejects(prepare(one()), { code: 'BUSY' })
    assert.equal(db.reads, 0)
    db.guard = 'idle'
    db.before = () => { db.guard = guard }
    await assert.rejects(prepare(one()), { code: 'BUSY' })
  })
}

for (const action of ['cancel', 'resume', 'dispose']) {
  test('respuesta tardía tras ' + action, async () => {
    const { db, s, prepare } = await setup()
    const entered = gate(), wait = gate()
    db.after = () => { entered.resolve(); return wait.promise }
    const controller = new AbortController()
    const pending = prepare(one(), controller.signal)
    await entered.promise
    if (action === 'cancel') controller.abort()
    else await s[action]()
    await assert.rejects(pending, { code: 'CANCELLED' })
    wait.resolve()
    if (action === 'cancel') assert.equal((await prepare(one())).status, 'verified')
    else await assert.rejects(prepare(one()), { code: 'CANCELLED' })
  })
}

test('cancelación durante drenaje conserva escritura y libera reserva al terminar', async () => {
  const { db, s, prepare } = await setup()
  const controller = new AbortController(), wait = gate()
  db.saving = () => wait.promise
  s.dispatch(edit)
  const pending = prepare(one(), controller.signal)
  controller.abort()
  await assert.rejects(prepare(one()), { code: 'BUSY' })
  wait.resolve()
  await assert.rejects(pending, { code: 'CANCELLED' })
  assert.equal(db.reads, 0)
  assert.equal(db.writes, 1)
  await prepare(one('A', 5))
})

test('papelera, selección y recuperación excluyen la preparación', async () => {
  const { db, s, prepare } = await setup()
  const active = db.rows[1]
  const trash = s.trash({ inspect: async () => ({
    target: { state: 'available', record: db.rows[0] }, active: { id: 'A', record: active },
  }) }, idle)
  const result = await trash.prepare({ operation: 'move', id: 'B', revision: 4 })
  assert.equal(result.status, 'ready')
  await assert.rejects(prepare(one()), { code: 'BUSY' })
  trash.cancel(result.intent)
  const hold = gate()
  db.loading = () => hold.promise
  const recovery = s.recover()
  await assert.rejects(prepare(one()), { code: 'CANCELLED' })
  await assert.rejects(s.exporter({ capture: assert.fail }, idle)(one()), { code: 'BUSY' })
  hold.resolve()
  await recovery
  await assert.rejects(prepare(one()), { code: 'CANCELLED' })
  assert.equal(db.reads, 0)
})

for (const [label, change] of [
  ['revisión', db => db.rows[0].revision++],
  ['mismo número con otro contenido activo', db => db.rows[1].character.money++],
  ['selección', db => db.active = null],
  ['papelera', db => db.rows[0].deletedAt = fixed],
  ['alta', db => db.rows.push(record('C'))],
  ['borrado', db => db.rows.shift()],
  ['duplicado', db => db.rows[0] = db.rows[1]],
]) {
  test('094 · cambio externo de ' + label, async () => {
    const { db, prepare } = await setup()
    change(db)
    await assert.rejects(prepare(all('A', 'B')), { code: 'ER07-17' })
    assert.equal(db.writes, 0)
  })
}

test('vacío, colección unitaria y límites', async () => {
  const { db, prepare } = await setup(null)
  db.rows = []
  await assert.rejects(prepare(all()), { code: 'EMPTY' })
  db.rows.push(record('A'))
  assert.deepEqual(decode(await prepare(all('A'))).records, db.rows)
  await assert.rejects(prepare(all('A', 'A')), { code: 'ER07-17' })
  await assert.rejects(prepare(all(...Array.from({ length: 1001 }, (_, i) => String(i)))), { code: 'ER07-05' })
  db.rows[0].character.identity.biography = 'x'.repeat(limits.collection)
  await assert.rejects(prepare(all('A')), { code: 'ER07-05' })
  await assert.rejects(readBytes(new Blob(['x'.repeat(limits.collection + 1)])), { code: 'ER07-05' })
})

test('095 · no hay archivos parciales ni exposición de errores internos', async () => {
  const { db, prepare } = await setup(null)
  db.rows.push(record('C'))
  for (const index of [1, 2]) {
    db.rows[index].character.equipment.armor[0].durability = -1
    await assert.rejects(prepare(all('A', 'B', 'C')), { code: 'ER07-18' })
    db.rows[index].character.equipment.armor[0].durability = 0
  }
  db.before = () => { throw Error('privado') }
  await assert.rejects(prepare(one()), { code: 'STORAGE', message: 'No se pudo leer el almacenamiento local' })
  db.before = undefined
  await prepare(one())
})

test('096 · sin navegador o sin verificación no se ofrece descarga', async () => {
  const { prepare } = await setup()
  await assert.rejects(createDownloads(prepare).replace(one()), { code: 'ER07-19' })
  await assert.rejects(createDownloads(async () => ({})).replace(one()), { code: 'ER07-18' })
})

// Se instala solo en el origen efímero de tests. No hay rutas de producción.
async function install(row, timestamp) {
  const local = await import('/src/infrastructure/local/character-repository.ts')
  const { run } = await import('/src/infrastructure/local/indexeddb.ts')
  const { createSession } = await import('/src/application/session.ts')
  const { createDownloads, readBytes } = await import('/src/infrastructure/browser/files.ts')
  const name = 'synthetic'
  const repo = local.createIndexedDbCharacterRepository(name)
  const port = local.localExport(name)
  const load = () => local.loadSession(undefined, name)
  const save = (c, revision) => local.saveSession(c, revision, name)
  const reset = async (persist = save) => {
    window.manager = createSession(load, persist)
    await manager.start()
    window.prepare = manager.exporter(port, () => 'idle', () => new Date(timestamp))
  }
  const add = id => repo.save({ ...row.character, id }, null)
  const target = (id, revision = 1) => ({ kind: 'character', id, revision })
  const batch = async () => ({ kind: 'collection',
    expected: (await repo.list()).map(r => target(r.character.id, r.revision)) })
  const errorOf = async promise => {
    try { await promise; return 'unexpected' }
    catch (error) { return [error.code, error.message, error.action] }
  }
  const stores = ['characters', 'settings']
  const dump = () => run(name, stores, 'readonly', s => {
    s.read(s.store('characters').getAll(), rows =>
      s.read(s.store('settings').getAllKeys(), keys =>
        s.read(s.store('settings').getAll(), values => s.finish({ rows, keys, values }))))
  })
  const write = fn => run(name, stores, 'readwrite', s => {
    fn(s.store('characters'), s.store('settings'))
    s.finish(null)
  })
  const traces = []
  const transaction = IDBDatabase.prototype.transaction
  IDBDatabase.prototype.transaction = function (...args) {
    const tx = transaction.apply(this, args)
    const trace = { mode: tx.mode, stores: Array.from(tx.objectStoreNames), done: false }
    traces.push(trace)
    tx.addEventListener('complete', () => { trace.done = true })
    return tx
  }

  const resources = []
  const create = URL.createObjectURL.bind(URL)
  const revoke = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => {
    const url = create(blob)
    resources.push({ type: blob.type, size: blob.size, url, revoked: false })
    return url
  }
  URL.revokeObjectURL = url => {
    resources.find(r => r.url === url).revoked = true
    revoke(url)
  }
  const clicks = []
  const button = document.createElement('button')
  button.style = 'position:fixed;top:0;left:0;width:150px;height:60px'
  button.textContent = 'Descargar'
  button.onclick = event => {
    for (let i = 0; i < 2; i++) {
      try {
        const { status, name, confirmed, notice } = file.request(event, window.repeat)
        clicks.push({ status, name, confirmed, code: notice.code })
      } catch (error) { clicks.push(error.code) }
    }
  }
  document.body.append(button)
  const downloads = createDownloads(async (intent, signal) => {
    window.verified = await prepare(intent, signal)
    return verified
  })
  Object.assign(window, { repo, port, reset, add, save, target, batch, dump, write, traces,
    resources, clicks, downloads, errorOf, readBytes, row, repeat: false })
}

async function browser(t, work) {
  const url = await origin(t)
  const folder = profile(t)
  await session(profile(t), async (tab, send) => {
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: folder })
    const open = async () => {
      const page = await tab(url)
      await page('(' + install + ')(' + JSON.stringify(template) + ',' + JSON.stringify(fixed) + ')')
      return page
    }
    const p = await open()
    await p("add('B').then(()=>add('A')).then(()=>add('T')).then(()=>repo.moveToTrash('T',1)).then(()=>repo.setActiveCharacterId('A')).then(()=>reset())")
    await work(p, open, folder)
  })
}

test('032–038 · Chrome, barreras de guardado y captura de dos pestañas', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    await q('reset()')
    const before = await p('dump()')
    const a = before.rows[0], b = before.rows[1]
    await p('traces.length=0')
    const [left, right] = await Promise.all([p, q].map(page => page(
      "prepare({kind:'collection',expected:[target('B'),target('A')]}).then(v=>Array.from(v.bytes()))")))
    assert.deepEqual(left, right)
    assert.deepEqual(deserialize(Uint8Array.from(left)).document.records, [a, b])
    assert.deepEqual(await p('traces'), [{ mode: 'readonly', stores: ['characters', 'settings'], done: true }])
    assert.deepEqual(await p('dump()'), before)

    // La escritura se retiene antes de entrar en IndexedDB. El exportador debe
    // esperar tanto el desbloqueo como complete de la transacción real.
    await p(`reset(async (...args) => { await barrier.promise; return save(...args) })`)
    await p(`traces.length=0; window.barrier=Promise.withResolvers()
      manager.dispatch({type:'SET_HEALTH',value:1})
      window.saving=manager.flush()
      window.pending=prepare(target('A')).then(v=>Array.from(v.bytes())); true`)
    assert.equal(await p('manager.snapshot().status'), 'saving')
    assert.deepEqual(await p('traces'), [])
    const bytes = await p('barrier.resolve(); pending')
    assert.deepEqual(await p('traces.map(t=>[t.mode,t.done])'), [['readwrite', true], ['readonly', true]])
    const saved = await p("repo.getById('A')")
    assert.equal(saved.revision, 2)
    assert.equal(saved.character.resources.health.current, 1)
    assert.deepEqual(deserialize(Uint8Array.from(bytes)).document.records, [saved])

    await p("manager.dispatch({type:'SET_HEALTH',value:2}); prepare(target('B')).then(v=>window.savedFile=v).then(()=>true)")
    assert.deepEqual(deserialize(Uint8Array.from(await p('Array.from(savedFile.bytes())'))).document.records, [b])
    assert.equal(await p("repo.getActiveCharacterId()"), 'A')
    assert.equal(await p("repo.getById('A').then(r=>r.revision)"), 3)
    await q("repo.setActiveCharacterId(null)")
    assert.equal(await p("errorOf(prepare(target('B'))).then(e=>e[0])"), 'ER07-17')
    await p('reset()')
    await p("prepare(target('B')).then(()=>true)")
    assert.equal(await p('repo.getActiveCharacterId()'), null)

    await p("batch().then(v=>window.intent=v)")
    await q("add('C')")
    assert.equal(await p('errorOf(prepare(intent)).then(e=>e[0])'), 'ER07-17')
    await q("repo.moveToTrash('C',1)")
    await p("batch().then(v=>window.intent=v)")
    await q("repo.restore('C',2)")
    assert.equal(await p('errorOf(prepare(intent)).then(e=>e[0])'), 'ER07-17')
    await q("repo.moveToTrash('C',3)")
    assert.equal(await p("errorOf(prepare(target('C',3))).then(e=>e[0])"), 'ER07-17')
    await q("repo.deletePermanently('C',4)")
    for (const id of ['C', 'T', 'missing']) {
      assert.equal(await p("errorOf(prepare(target('" + id + "'))).then(e=>e[0])"), 'ER07-17')
    }
    await q("repo.save({...row.character,id:'B',money:99},1)")
    assert.deepEqual(deserialize(Uint8Array.from(await p('Array.from(savedFile.bytes())'))).document.records, [b])
    assert.equal(await p("errorOf(prepare(target('B'))).then(e=>e[0])"), 'ER07-17')
    await q("write((_,settings)=>settings.put(true,['retiredCharacterId','B']))")
    assert.equal(await p("errorOf(prepare(target('B',2))).then(e=>e[0])"), 'ER07-17')
    assert.equal(await p('batch().then(i=>errorOf(prepare(i))).then(e=>e[0])'), 'INVALID')
  })
})

test('080, 093–097 · Chrome, archivo ilegible, cambios externos y errores recuperables', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    assert.deepEqual(await p("errorOf(readBytes({size:1,arrayBuffer:async()=>{throw Error('privado')}}))"),
      ['ER07-03', 'No se pudo leer', 'Descargar localmente'])
    await p("reset(async()=>{throw {code:'STORAGE_ERROR'}})")
    await p("manager.dispatch({type:'SET_HEALTH',value:1})")
    assert.deepEqual(await p("errorOf(prepare(target('B')))"), ['ER07-16','Hay cambios sin guardar','Reintentar guardado'])
    assert.equal(await p('manager.hasChanges()'), true)
    await p('reset(async (...args)=>{await barrier.promise;return save(...args)})')
    await p(`window.barrier=Promise.withResolvers()
      manager.dispatch({type:'SET_HEALTH',value:1})
      window.pending=errorOf(prepare(target('B'))); true`)
    await q("repo.save({...row.character,id:'B',money:98},1)")
    assert.deepEqual(await p('barrier.resolve();pending'), ['ER07-17','La ficha ha cambiado','Actualizar vista'])
    await q(`repo.getById('B').then(r=>{r.character.equipment.armor[0].durability=-1
      return write(store=>store.put(r))})`)
    assert.deepEqual(await p("errorOf(downloads.replace(target('B',2)))"),
      ['ER07-18','No se pudo verificar la copia','Conservar ficha y diagnosticar'])
    await q("write(store=>store.put({character:{id:'B'}}))")
    assert.equal(await p("errorOf(prepare(target('B',2))).then(e=>e[0])"), 'INVALID')
    await p('URL.createObjectURL=undefined')
    assert.deepEqual(await p("errorOf(downloads.replace(target('A',2)))"),
      ['ER07-19','Descarga no disponible','Cambiar navegador'])
    assert.deepEqual(await p('resources'), [])
  })
})

async function click(page, clickCount = 1) {
  for (const type of ['mousePressed', 'mouseReleased']) {
    await page.command('Input.dispatchMouseEvent', { type, x: 30, y: 25, button: 'left', clickCount })
  }
}

// Chrome renombra el temporal al completar. Exigir además tamaño y bytes exactos.
async function completed(dir, name, size) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const files = await readdir(dir)
    if (files.includes(name) && !files.some(f => f.endsWith('.crdownload'))) {
      const bytes = await readFile(join(dir, name))
      if (bytes.length === size) return bytes
    }
    await delay(25)
  }
  assert.fail('Sin archivo completo en el perfil temporal')
}

test('039–042, 097 · descarga física individual, repetición y colección sin red', async t => {
  await browser(t, async (p, _, dir) => {
    const before = await p('dump()')
    const intent = await p('batch()')
    await p.command('Network.enable', {})
    await p.command('Network.emulateNetworkConditions', {
      offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
    })
    await p('traces.length=0; downloads.replace(target("B")).then(f=>{window.old=f})')
    await p('downloads.replace(target("A")).then(f=>{window.file=f})')
    assert.equal(await p('resources[0].revoked'), true)
    assert.equal(await p("errorOf(Promise.resolve().then(()=>old.request({}))).then(e=>e[0])"), 'CANCELLED')
    assert.deepEqual(await readdir(dir), [])
    for (let i = 0; i < 3; i++) {
      if (i === 1) await p('window.repeat=true')
      if (i === 2) await p(`window.repeat=false; downloads.replace(${JSON.stringify(intent)}).then(f=>{window.file=f})`)
      const expected = Uint8Array.from(await p('Array.from(verified.bytes())'))
      assert.equal(await p('resources.at(-1).type'), 'application/json')
      const start = performance.now()
      await click(p)
      const [result, duplicate] = await p('clicks.splice(0)')
      assert.equal(duplicate, 'BUSY')
      const name = 'UROBOROS_' + (i === 2 ? 'Coleccion' : 'Personaje') +
        '_2026-12-29_183012Z_v1' + (i ? '_' + i : '') + '.json'
      assert.deepEqual(result, { name, status: 'requested', confirmed: false, code: 'ER07-20' })
      const bytes = await completed(dir, name, expected.length)
      t.diagnostic(name + ' · ' + bytes.length + ' bytes · ' + (performance.now() - start).toFixed(2) + ' ms')
      assert.deepEqual(new Uint8Array(bytes), expected)
      assert.deepEqual(deserialize(bytes).document.records, before.rows.slice(0, i === 2 ? 2 : 1))
      assert.equal(await p('resources.at(-1).revoked'), false)
      if (!i) {
        await click(p, 2)
        assert.deepEqual(await p('clicks.splice(0)'), ['BUSY','BUSY'])
      }
    }
    await p('downloads.clear()')
    assert.equal((await readdir(dir)).length, 3)
    assert.deepEqual(await p('traces.map(t=>t.mode)'), ['readonly','readonly','readonly'])
    assert.deepEqual(await p('dump()'), before)
  })
})

test('vista obsoleta, cambio del objeto de intención y selección en curso', async () => {
  const { db, s, prepare } = await setup()
  const intent = one('B')
  const pending = prepare(intent)
  intent.id = 'A'
  assert.equal((await pending).references[0].id, 'B')
  const wait = gate()
  const selecting = s.select('B', () => wait.promise)
  await assert.rejects(prepare(one()), { code: 'BUSY' })
  wait.resolve(db.rows[0])
  assert.equal(await selecting, true)
  await assert.rejects(prepare(one()), { code: 'CANCELLED' })
})

test('Chrome · cancelación, revocación diferida e interrupción simulada del enlace', async t => {
  await browser(t, async (p, _, dir) => {
    await p("downloads.replace(target('A')).then(f=>{window.file=f})")
    await p('manager.resume()')
    assert.equal(await p('resources[0].revoked'), true)
    await click(p)
    assert.deepEqual(await p('clicks.splice(0)'), ['CANCELLED','CANCELLED'])
    await p("reset().then(()=>downloads.replace(target('B'))).then(f=>{window.file=f})")
    await p(`window.deferred=[]
      const originalTimeout=window.setTimeout
      window.setTimeout=(fn,ms,...args)=>ms===60000?deferred.push(fn):originalTimeout(fn,ms,...args)
      HTMLAnchorElement.prototype.click=()=>{throw Error('interrumpida')}; true`)
    await click(p)
    assert.deepEqual(await p('clicks.splice(0)'), ['ER07-20','BUSY'])
    await p('downloads.clear()')
    assert.equal(await p('resources[1].revoked'), false)
    assert.equal(await p('deferred.length'), 1)
    await p('deferred.pop()()')
    assert.equal(await p('resources[1].revoked'), true)
    assert.deepEqual(await readdir(dir), [])
  })
})

test('Chrome · diferencia real al releer, no se crea URL', async t => {
  await browser(t, async p => {
    // Solo el doble del codificador de este perfil altera un número aún válido.
    await p(`const encode=TextEncoder.prototype.encode
      TextEncoder.prototype.encode=function(text){
        return encode.call(this,text.replace('"money":0.125','"money":0.126'))
      }; true`)
    assert.equal(await p("errorOf(downloads.replace(target('A'))).then(e=>e[0])"), 'ER07-18')
    assert.deepEqual(await p('resources'), [])
  })
})

test('Chrome · almacenamiento vacío, una disponible y colección corrupta', async t => {
  await browser(t, async p => {
    await p("repo.moveToTrash('A',1).then(()=>repo.moveToTrash('B',1)).then(()=>reset())")
    assert.equal(await p("errorOf(prepare({kind:'collection',expected:[]})).then(e=>e[0])"), 'EMPTY')
    await p("repo.restore('B',2)")
    assert.deepEqual(await p("batch().then(prepare).then(v=>v.references)"), [{ id:'B', revision:3 }])
    await p("write(store=>store.put({character:{id:'Z'}}))")
    assert.equal(await p("errorOf(prepare({kind:'collection',expected:[target('B',3)]})).then(e=>e[0])"), 'INVALID')
  })
})

test('Chrome · alta externa mientras se captura la colección, sin mezcla de cortes', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    const before = await p('dump()')
    await p(`window.started=Promise.withResolvers()
      const cursor=IDBObjectStore.prototype.openCursor
      IDBObjectStore.prototype.openCursor=function(...args){
        const request=cursor.apply(this,args)
        if(this.name==='characters') request.addEventListener('success',()=>started.resolve(),{once:true})
        return request
      }
      window.pending=prepare({kind:'collection',expected:[target('A'),target('B')]}).then(v=>Array.from(v.bytes()))
      started.promise`)
    await q("add('C')")
    const cut = deserialize(Uint8Array.from(await p('pending'))).document.records
    assert.deepEqual(cut, before.rows.slice(0, 2))
    assert.equal(await p('batch().then(i=>i.expected.length)'), 3)
  })
})

test('Chrome · medición por etapas con 1000 fichas sintéticas y límite de registros', async t => {
  await browser(t, async p => {
    await p(`write(store=>{
      for(let i=0;i<998;i++) store.add({...row,character:{...row.character,id:'item-'+i}})
    })`)
    await p(`window.app=undefined; import('/src/application/exchange/export.ts').then(m=>{window.app=m})`)
    await p(`window.expected=undefined; batch().then(i=>{window.expected=i})`)
    const heap = async () => {
      const { usedSize, backingStorageSize } = await p.command('Runtime.getHeapUsage', {})
      return [usedSize, backingStorageSize]
    }
    const start = await heap()
    const capture = await p(`(async()=>{
      window.source=await repo.getById('A')
      const start=performance.now()
      window.cut=await port.capture(null,new AbortController().signal)
      return performance.now()-start
    })()`)
    const captured = await heap()
    const stages = await p(`(()=>{
      const begin=performance.now()
      const records=app.checkCut(cut,app.expectations(expected,source),source)
      const checked=performance.now()
      window.measured=app.verifySnapshot('collection',records,()=>new Date('${fixed}'),new AbortController().signal)
      return [checked-begin,performance.now()-checked,measured.size,measured.references.length]
    })()`)
    assert.equal(stages[3], 1000)
    const serialized = await heap()
    const blob = await p(`(async()=>{
      const {createDownloads}=await import('/src/infrastructure/browser/files.ts')
      window.adapter=createDownloads(async()=>measured)
      const begin=performance.now()
      await adapter.replace(expected)
      return performance.now()-begin
    })()`)
    const prepared = await heap()
    await p('adapter.clear(); window.cut=window.measured=undefined')
    assert.equal(await p('resources[0].revoked'), true)
    await p.command('HeapProfiler.collectGarbage', {})
    const released = await heap()
    t.diagnostic(JSON.stringify({ capture, stages, blob, start, captured, serialized, prepared, released }))
    await p("add('overflow')")
    assert.equal(await p("errorOf(prepare(expected)).then(e=>e[0])"), 'ER07-05')
  })
})

test('Chrome · cancelación del consumidor antes de obtener los bytes y nueva preparación', async t => {
  await browser(t, async p => {
    const status = await p(`(async()=>{
      const pending=downloads.replace(target('A'))
      downloads.clear()
      return errorOf(pending)
    })()`)
    assert.equal(status[0], 'CANCELLED')
    assert.deepEqual(await p('resources'), [])
    await p("downloads.replace(target('B')).then(f=>{window.file=f})")
    await p('manager.dispose()')
    assert.equal(await p('resources[0].revoked'), true)
  })
})

test('Chrome · ningún cambio de papelera o retirada se omite de una intención previa', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    await p('batch().then(i=>window.expected=i)')
    await q("repo.moveToTrash('B',1)")
    assert.equal(await p("errorOf(prepare(expected)).then(e=>e[0])"), 'ER07-17')
    await q("repo.restore('B',2)")
    assert.equal(await p("errorOf(prepare(expected)).then(e=>e[0])"), 'ER07-17')
    await q("repo.moveToTrash('B',3).then(()=>repo.deletePermanently('B',4))")
    const before = await p('dump()')
    const result = await p('batch().then(prepare).then(v=>Array.from(v.bytes()))')
    assert.deepEqual(deserialize(Uint8Array.from(result)).document.records, [before.rows[0]])
    assert.deepEqual(await p('dump()'), before)
  })
})

test('Chrome · conflicto de guardado de otra pestaña conserva cambios y no captura', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    await q("repo.save({...row.character,id:'A',money:8},1)")
    const error = await p(`traces.length=0
      manager.dispatch({type:'SET_HEALTH',value:1})
      errorOf(prepare(target('B')))`)
    assert.equal(error[0], 'ER07-17')
    assert.equal(await p('manager.snapshot().status'), 'conflict')
    assert.equal(await p('manager.hasChanges()'), true)
    assert.deepEqual(await p('traces.map(t=>t.mode)'), ['readwrite'])
    assert.equal(await q("repo.getById('A').then(r=>r.character.money)"), 8)
  })
})
