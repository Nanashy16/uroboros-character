import { ImportError } from '../src/application/exchange/port.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createSession } from '../src/application/session.ts'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { readBytes } from '../src/infrastructure/browser/files.ts'
import { origin, profile, session } from './helpers/chrome.mjs'

const file = JSON.parse(readFileSync(new URL('./fixtures/exchange/full.json', import.meta.url)))
const source = file.records[0]
source.character.id = 'A'
source.character.identity.name = '  Águila 🐍  '
Object.assign(source.character.inventory[0], { quantity: 0, equippedQuantity: 0 })
const bytes = serialize(file)
const fixed = '2026-12-29T19:00:00.000Z'
const code = n => ({ code: 'ER07-' + n })
const edit = { type: 'SET_HEALTH', value: 1 }

async function setup(selected = false) {
  const db = { active: selected ? structuredClone(source) : null, writes: 0, saves: 0, guard: 'idle' }
  const manager = createSession(async () => structuredClone(db.active), async (character, revision) => {
    await db.saving?.()
    db.saves++
    db.active = { ...db.active, character, revision: revision + 1 }
    return structuredClone(db.active)
  })
  await manager.start()
  const port = {
    inspect: async () => ({ active: structuredClone(db.active), matches: [], original: 'missing' }),
    async insert(_, view, record) {
      db.writes++
      db.record = structuredClone(record)
      await db.sending?.()
    },
    async check() {
      await db.reading?.()
      return structuredClone({ active: db.active, record: db.record, retired: db.retired })
    },
  }
  const api = manager.importer(port, () => db.guard, () => db.generate ? db.generate() : 'B', () => new Date(fixed))
  await api.open(bytes)
  const { token } = await api.preview(0)
  return { db, manager, api, token, port }
}

for (const index of [0, 1, 2]) {
  test('043/065 · colección, índice ' + index + ', aislamiento y equivalencia', async () => {
    const { db, api } = await setup()
    const records = ['X','Y','Z'].map(id => ({ ...source, character: { ...source.character, id } }))
    const data = serialize({ ...file, kind: 'collection', records })
    const list = await api.open(() => readBytes(new Blob([data])))
    assert.equal(list.choices.length, 3)
    list.choices[index].id = 'mutated'
    data.fill(0)
    const preview = await api.preview(index)
    assert.equal(db.writes, 0)
    assert.equal(preview.emptyItems, true)
    assert.deepEqual(preview.source, records[index])
    preview.source.character.inventory.length = 0
    preview.view.matches.push({})
    assert.equal((await api.confirm(preview.token)).status, 'confirmed')
    assert.deepEqual(db.record, { ...source, character: { ...source.character, id: 'B' },
      revision: 1, createdAt: fixed, updatedAt: fixed })
    assert.equal(db.writes, 1)
  })
}

for (const change of [
  doc => { doc.formatVersion = 2 },
  doc => { doc.records[1].character.id = '' },
  doc => { doc.records[1].revision = 0 },
  doc => { doc.records[1].character.id = 'A' },
]) {
  test('043 · rechazo integral ' + change.toString(), async () => {
    const { db, api, token } = await setup()
    const doc = structuredClone({ ...file, kind: 'collection', records: [source, structuredClone(source)] })
    doc.records[1].character.id = 'X'
    change(doc)
    await assert.rejects(api.open(new TextEncoder().encode(JSON.stringify(doc))))
    await assert.rejects(api.confirm(token), code(22))
    assert.equal(db.writes, 0)
  })
}

test('059 · lectura tardía, cambio de opción y cancelación', async () => {
  const { api, token, db } = await setup()
  const gate = Promise.withResolvers()
  const old = api.open(() => gate.promise)
  await api.open(bytes)
  gate.resolve(bytes)
  await assert.rejects(old, code(22))
  await assert.rejects(api.confirm(token), code(22))
  const first = await api.preview(0)
  const last = await api.preview(0)
  await assert.rejects(api.confirm(first.token), code(22))
  assert.equal(api.cancel(), true)
  await assert.rejects(api.confirm(last.token), code(22))
  assert.equal(db.writes, 0)
})

for (const guard of ['open', 'uncertain', 'unknown']) {
  test('056/058/098 · guardia ' + guard, async () => {
    const { api, token, db } = await setup()
    db.guard = guard
    await assert.rejects(api.confirm(token), code(21))
    assert.equal(db.writes, 0)
    db.guard = 'idle'
    await api.preview(0)
  })
}

for (const [n, generate] of [[24, () => { throw Error() }], [25, () => 'A']]) {
  test('Identidad · ER07-' + n, async () => {
    const { api, token, db } = await setup()
    db.generate = generate
    await assert.rejects(api.confirm(token), code(n))
    assert.equal(db.writes, 0)
  })
}

for (const mode of ['pending', 'sending', 'failed', 'conflict']) {
  test('055/100 · drenaje ' + mode, async () => {
    const { api, token, db, manager } = await setup(true)
    const gate = Promise.withResolvers()
    db.saving = async () => {
      await gate.promise
      if (mode === 'failed' || mode === 'conflict')
        throw { code: mode === 'failed' ? 'STORAGE_ERROR' : 'REVISION_CONFLICT' }
    }
    manager.dispatch(edit)
    const saving = mode === 'sending' && manager.flush()
    const pending = api.confirm(token)
    gate.resolve()
    await saving
    const failed = ['failed','conflict'].includes(mode)
    await assert.rejects(pending, code(failed ? 21 : 23))
    assert.equal(manager.hasChanges(), failed)
    assert.equal(db.writes, 0)
    assert.equal(db.saves, failed ? 0 : 1)
    if (!failed) await api.preview(0)
  })
}

test('060/061 · doble envío, reanudación, cambio externo y bloqueo de edición', async () => {
  const { api, token, db, manager } = await setup(true)
  const gate = Promise.withResolvers(), entered = Promise.withResolvers()
  db.sending = () => { entered.resolve(); return gate.promise }
  const pending = api.confirm(token)
  await entered.promise
  await assert.rejects(api.confirm(token), code(21))
  assert.equal(api.cancel(), false)
  manager.resume()
  manager.dispatch(edit)
  assert.equal(manager.hasChanges(), false)
  db.active.revision++
  gate.resolve()
  assert.equal((await pending).status, 'confirmed')
  assert.equal(manager.snapshot().status, 'conflict')
  assert.equal(db.writes, 1)
})

test('061 · cierre después de enviar mantiene el resultado', async () => {
  const { api, token, db, manager } = await setup()
  db.sending = () => manager.dispose()
  assert.equal((await api.confirm(token)).status, 'confirmed')
  assert.equal(api.result().id, 'B')
  await assert.rejects(api.preview(0), code(21))
})

for (const observation of ['matching', 'missing', 'different', 'retired', 'trash', 'unreadable']) {
  test('062/106–108 · respuesta perdida y consulta ' + observation, async () => {
    const { api, token, db, manager, port } = await setup()
    db.sending = () => { throw Error() }
    const result = await api.confirm(token)
    assert.equal(result.error.code, 'ER07-29')
    assert.equal(manager.importer(port, () => 'idle'), api)
    await assert.rejects(api.open(bytes), code(21))
    db.active = source
    if (observation === 'missing' || observation === 'retired') db.record = null
    if (observation === 'retired') db.retired = true
    if (observation === 'different') db.record.revision++
    if (observation === 'trash') db.record.deletedAt = fixed
    if (observation === 'unreadable') db.reading = () => { throw Error() }
    for (let i = 0; i < 2; i++) {
      const row = await api.check()
      assert.equal(row.status, 'uncertain')
      assert.equal(row.observation, observation)
      assert.equal(row.error.code, observation === 'unreadable' ? 'ER07-30' : 'ER07-31')
      if (observation !== 'unreadable') assert.equal(row.selectionChanged, true)
    }
    assert.equal(db.writes, 1)
    assert.equal(api.acknowledgeUncertainty(), true)
    await assert.rejects(api.confirm(token), code(22))
    assert.equal(createSession(async () => null, async () => {}).importer(port, () => 'idle').result(), undefined)
  })
}

test('063 · solo repetir la lectura tras alta confirmada', async () => {
  const { api, token, db } = await setup()
  await api.confirm(token)
  db.reading = () => { throw Error() }
  assert.equal((await api.check()).status, 'confirmed')
  db.reading = undefined
  assert.equal((await api.check()).observation, 'matching')
  await assert.rejects(api.confirm(token), code(22))
  assert.equal(db.writes, 1)
})

async function install(data) {
  const local = await import('/src/infrastructure/local/character-repository.ts')
  const { run } = await import('/src/infrastructure/local/indexeddb.ts')
  const { createSession } = await import('/src/application/session.ts')
  const db = 'synthetic-import'
  const repo = local.createIndexedDbCharacterRepository(db)
  const add = (id, name = data.character.identity.name) => repo.save({ ...data.character, id,
    identity: { ...data.character.identity, name } }, null)
  const dump = () => run(db, ['characters','settings'], 'readonly', s =>
    s.read(s.store('characters').getAll(), rows =>
      s.read(s.store('settings').getAllKeys(), keys =>
        s.read(s.store('settings').getAll(), values => s.finish({ rows, keys, values })))))
  const mark = id => run(db, ['settings'], 'readwrite', s => {
    s.store('settings').put(false, ['retiredCharacterId',id])
    s.finish(null)
  })
  const start = async () => {
    const manager = createSession(() => local.loadSession(undefined, db),
      (c, r) => local.saveSession(c, r, db))
    await manager.start()
    const idle = () => 'idle'
    Object.assign(window, { manager, api: manager.importer(local.localImport(db), idle,
      () => window.nextId ?? crypto.randomUUID()), trash: manager.trash(local.localTrash(db), idle),
      prepare: manager.exporter(local.localExport(db), idle) })
  }
  async function review(input, index = 0) {
    await window.api.open(Uint8Array.from(input))
    const preview = await window.api.preview(index)
    window.ticket = preview.token
    return preview.view.original
  }
  async function sendCopy() {
    try { return await window.api.confirm(window.ticket) }
    catch (error) { return error.code }
  }
  Object.assign(window, { repo, dump, add, start, review, sendCopy, mark })
}

async function browser(t, work, restart) {
  const url = await origin(t), dir = profile(t)
  async function open(tab) {
    const page = await tab(url)
    await page('(' + install + ')(' + JSON.stringify(source) + ')')
    return page
  }
  await session(dir, async tab => {
    const page = await open(tab)
    await page("add('A').then(()=>add('B')).then(()=>add('C')).then(()=>add('T')).then(()=>add('R'))" +
      ".then(()=>repo.moveToTrash('T',1)).then(()=>repo.moveToTrash('R',1))" +
      ".then(()=>repo.deletePermanently('R',2)).then(()=>repo.setActiveCharacterId('A')).then(start)")
    await work(page, () => open(tab))
  })
  if (restart) await session(dir, async tab => restart(await open(tab)))
}

function review(id, name = source.character.identity.name, revision = 4) {
  const row = structuredClone(source)
  row.character.id = id
  row.character.identity.name = name
  row.revision = revision
  return 'review(' + JSON.stringify([...serialize({ ...file, records: [row] })]) + ')'
}

test('043–053/064–065 · Chrome, B → C → A, identidades, terceros y reinicio', async t => {
  let final
  await browser(t, async p => {
    for (const [id, state] of [['X','missing'],['A','selected'],['B','available'],['T','trash'],['R','retired'],['X','missing']]) {
      const before = await p('dump()')
      assert.equal(await p(review(id)), state)
      assert.deepEqual(await p('dump()'), before)
      const result = await p('sendCopy()')
      assert.equal(result.status, 'confirmed')
      assert.notEqual(result.id, id)
      const after = await p('dump()')
      const row = after.rows.find(r => r.character.id === result.id)
      assert.equal(row.revision, 1)
      assert.equal(row.createdAt, row.updatedAt)
      assert.equal(new Date(row.createdAt).toISOString(), row.createdAt)
      assert.deepEqual(row.character, { ...source.character, id: result.id })
      assert.deepEqual(calculateCharacterStats(row.character), calculateCharacterStats(source.character))
      after.rows = after.rows.filter(r => r !== row)
      assert.deepEqual(after, before)
      assert.equal(await p('api.check().then(v=>v.observation)'), 'matching')
    }
    await p('repo.setActiveCharacterId(null).then(start)')
    for (const kind of ['character','collection']) {
      const before = await p('dump()')
      const expected = before.rows.filter(r => !r.deletedAt).map(r => ({ id: r.character.id, revision: r.revision }))
      const intent = kind === 'character' ? { kind, id: 'B', revision: 1 } : { kind, expected }
      const payload = await p('prepare(' + JSON.stringify(intent) + ').then(v=>Array.from(v.bytes()))')
      const records = deserialize(Uint8Array.from(payload)).document.records
      const i = Math.floor(records.length / 2)
      await p('review(' + JSON.stringify(payload) + ',' + i + ')')
      const result = await p('sendCopy()')
      assert.equal(result.status, 'confirmed')
      final = await p('dump()')
      assert.equal(final.rows.length, before.rows.length + 1)
      assert.deepEqual(final.rows.find(r => r.character.id === result.id).character,
        { ...records[i].character, id: result.id })
      assert.deepEqual(final.keys, before.keys)
      assert.deepEqual(final.values, before.values)
      assert.equal(await p('repo.getActiveCharacterId()'), null)
    }
  }, async p => assert.deepEqual(await p('dump()'), final))
})

test('054–055/057/099–100 · Chrome, dos pestañas y exclusión con papelera', async t => {
  await browser(t, async (p, open) => {
    const q = await open()
    await q('start()')
    await p(review('X'))
    assert.equal(await p("trash.prepare({operation:'move',id:'B',revision:1}).then(v=>{window.move=v.intent;return v.status})"), 'ready')
    assert.equal(await p('sendCopy()'), 'ER07-21')
    await p('trash.cancel(move)')
    await Promise.all([p, q].map(page => page(review('X'))))
    const results = await Promise.all([p('sendCopy()'), q('sendCopy()')])
    assert.equal(results.filter(r => r.status === 'confirmed').length, 1)
    assert.ok(results.includes('ER07-22'))
    await p(review('X'))
    await q("add('N','áGUILA 🐍')")
    assert.equal(await p('sendCopy()'), 'ER07-22')
    for (const change of ["repo.moveToTrash('B',1)", "repo.restore('B',2)",
      "repo.moveToTrash('B',3)", "repo.deletePermanently('B',4)"]) {
      await p(review('B','Otro nombre',1))
      await q(change)
      assert.equal(await p('sendCopy()'), 'ER07-22')
    }
    await p(review('A'))
    await q("repo.setActiveCharacterId('C')")
    assert.equal(await p('sendCopy()'), 'ER07-23')
    await q("repo.setActiveCharacterId('A')")
    await p(review('A'))
    await q("dump().then(v=>repo.save(v.rows.find(r=>r.character.id==='A').character,1))")
    assert.equal(await p('sendCopy()'), 'ER07-23')
  })
})

test('102–105 · colisiones, aborto después de add, cuota inyectada y marca inválida', async t => {
  await browser(t, async p => {
    const before = await p('dump()')
    for (const id of ['A','B','T','R']) {
      await p("window.nextId='" + id + "';" + review('X'))
      assert.equal(await p('sendCopy()'), 'ER07-25')
      assert.deepEqual(await p('dump()'), before)
    }
    await p("window.nextId='new-copy';window.originalAdd=IDBObjectStore.prototype.add;true")
    for (const n of [26,27]) {
      await p(review('X'))
      await p(n === 26 ?
        "IDBObjectStore.prototype.add=function(){throw new DOMException('test','QuotaExceededError')};true" :
        "IDBObjectStore.prototype.add=function(...args){const r=originalAdd.apply(this,args);r.onsuccess=()=>this.transaction.abort();return r};true")
      assert.equal(await p('sendCopy()'), 'ER07-' + n)
      await p('IDBObjectStore.prototype.add=originalAdd;true')
      assert.deepEqual(await p('dump()'), before)
    }
    await p(review('X'))
    await p("mark('X')")
    assert.equal(await p('sendCopy()'), 'ER07-28')
    assert.deepEqual((await p('dump()')).rows, before.rows)
  })
})

test('043/061 · cancelar durante la reserva anterior al envío', async () => {
  const { api, token, db } = await setup()
  const pending = api.confirm(token)
  assert.equal(api.cancel(), true)
  assert.equal((await pending).status, 'cancelled')
  assert.equal(db.writes, 0)
  await api.open(bytes)
  await api.preview(0)
})

test('098 · exportación comparte la reserva y la devuelve', async () => {
  const { manager, api, token, db } = await setup(true)
  const gate = Promise.withResolvers(), entered = Promise.withResolvers()
  const prepare = manager.exporter({ capture: () => { entered.resolve(); return gate.promise } }, () => 'idle')
  const pending = prepare({ kind: 'character', id: 'A', revision: source.revision })
  await entered.promise
  await assert.rejects(api.confirm(token), code(21))
  gate.resolve({ active: structuredClone(source), records: [structuredClone(source)] })
  await pending
  assert.equal(db.writes, 0)
  await api.preview(0)
})

test('060 · reanudación anterior al envío invalida el consentimiento', async () => {
  const { manager, api, token, db } = await setup(true)
  await manager.resume()
  await assert.rejects(api.confirm(token), code(23))
  assert.equal(db.writes, 0)
  await api.preview(0)
})

test('050 · revisión anterior, igual o superior y distinto nombre solo informan', async () => {
  const { api, port } = await setup()
  for (const delta of [-1,0,1]) {
    const local = structuredClone(source)
    local.revision -= delta
    local.character.identity.name = 'Local'
    port.inspect = async () => ({ active: null, original: 'available',
      matches: [{ id: 'A', revision: local.revision, name: 'Local' }] })
    const preview = await api.preview(0)
    assert.equal(preview.revisionDifference, delta)
    assert.equal(preview.source.character.identity.name, source.character.identity.name)
    assert.equal(preview.view.matches[0].name, 'Local')
  }
})

test('062 · consulta simultánea bloqueada, sin reenvío', async () => {
  const { api, token, db } = await setup()
  db.sending = () => { throw Error() }
  await api.confirm(token)
  const gate = Promise.withResolvers()
  db.reading = () => gate.promise
  const reading = api.check()
  await assert.rejects(api.check(), code(21))
  assert.equal(api.acknowledgeUncertainty(), false)
  gate.resolve()
  assert.equal((await reading).observation, 'matching')
  assert.equal(db.writes, 1)
})

for (const mode of ['abort', 'quota', 'collision', 'stale', 'success', 'uncertain', 'cancel']) {
  test('INC-T07C-01 · segunda importación ' + mode, async () => {
    const { api, db, port } = await setup()
    const rows = new Map()
    const reads = []
    let sequence = 0
    db.generate = () => 'new-' + (++sequence)
    const second = structuredClone(source)
    second.character.id = 'second'
    const records = [source, second]
    await api.open(serialize({ ...file, kind: 'collection', records }))
    const failure = { abort: 27, quota: 26, collision: 25, stale: 22 }[mode]
    let sends = 0
    port.insert = async (_, view, record) => {
      sends++
      if (sends === 2 && failure) throw new ImportError(failure)
      const id = record.character.id
      rows.set(id, structuredClone(record))
      if (sends === 2 && mode === 'uncertain') throw Error('lost')
    }
    port.check = async id => {
      reads.push(id)
      return { active: null, retired: false, record: structuredClone(rows.get(id)) }
    }
    const first = await api.preview(0)
    assert.deepEqual(await api.confirm(first.token), { status: 'confirmed', id: 'new-1' })
    const original = structuredClone(rows.get('new-1'))
    const next = await api.preview(1)
    await assert.rejects(api.confirm(first.token), code(22))
    assert.equal(api.result().id, 'new-1')
    const pending = api.confirm(next.token)
    const during = api.result()
    if (mode === 'cancel') assert.equal(api.cancel(), true)
    if (failure) await assert.rejects(pending, code(failure))
    else assert.equal((await pending).status, mode === 'cancel' ? 'cancelled' :
      mode === 'uncertain' ? 'uncertain' : 'confirmed')
    if (failure || mode === 'cancel') {
      const result = api.result()
      const check = await api.check().catch(error => error.code)
      assert.deepEqual({ result, check, reads }, { result: undefined, check: 'ER07-21', reads: [] })
      assert.equal(rows.size, 1)
    } else {
      const status = mode === 'uncertain' ? 'uncertain' : 'confirmed'
      if (mode === 'uncertain') {
        await assert.rejects(api.preview(0), code(21))
        await assert.rejects(api.confirm(next.token), code(21))
        await assert.rejects(api.open(bytes), code(21))
      }
      assert.deepEqual(api.result(), { status, id: 'new-2' })
      for (let i = 0; i < 2; i++) {
        const observed = await api.check()
        assert.equal(observed.status, status)
        assert.equal(observed.id, 'new-2')
        assert.equal(observed.observation, 'matching')
      }
      assert.deepEqual(reads, ['new-2', 'new-2'])
      assert.equal(rows.size, 2)
    }
    assert.equal(during, undefined)
    assert.equal(sends, mode === 'cancel' ? 1 : 2)
    assert.deepEqual(rows.get('new-1'), original)
  })
}
