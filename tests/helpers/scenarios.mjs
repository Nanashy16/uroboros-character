import { createIndexedDbCharacterRepository as factory } from '/src/infrastructure/local/character-repository.ts'

function check(ok, label) { if (!ok) throw Error(label) }
function equal(a,b) { check(JSON.stringify(a) === JSON.stringify(b), JSON.stringify({a,b})) }
async function rejects(promise, code) {
  try { await promise } catch (error) { equal(error.code, code); return error }
  throw Error('Se esperaba ' + code)
}

function open(name, version, upgrade) {
  return new Promise((resolve,reject) => {
    const req = indexedDB.open(name, version)
    req.onupgradeneeded = () => upgrade?.(req.result)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function raw(name, action) {
  const db = await open(name)
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction(['characters','settings'], 'readwrite')
      const requests = action(tx.objectStore('characters'), tx.objectStore('settings'))
      tx.oncomplete = () => resolve(requests?.map(req => req.result))
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

const selected = 'activeCharacterId'
const mark = id => ['retiredCharacterId', id]
const snapshot = name => raw(name, (c,s) => [c.getAll(), s.getAllKeys(), s.getAll()])

function legacy(name, record, invalid = false) {
  return open(name, 1, db => {
    db.createObjectStore('characters', {keyPath: 'character.id'}).put(record)
    db.createObjectStore('settings', {autoIncrement:invalid}).put(record.character.id, selected)
  })
}

export const cases = {
  async lifecycle({repo:a, name, input, id}) {
    const b = factory(name)
    check((await a.list()).length === 0 && await a.getById(id) === null, 'vacío')
    const copy = structuredClone(input)
    const pending = a.save(copy, null)
    copy.money++
    const first = await pending
    check(first.revision === 1 && first.character.money === input.money, 'copia inicial')
    first.character.money++
    check(JSON.stringify((await b.getById(id)).character) === JSON.stringify(input), 'reapertura')
    await rejects(b.save(input, null), 'DUPLICATE_ID')
    const results = await Promise.allSettled([a.save(input, 1), b.save({...input, money: 9}, 1)])
    const winner = results.find(r => r.status === 'fulfilled')?.value
    const error = results.find(r => r.status === 'rejected')?.reason
    check(winner?.revision === 2 && error?.code === 'REVISION_CONFLICT' &&
      error.expected === 1 && error.actual === 2 && winner.createdAt === first.createdAt &&
      (await a.getById(id)).character.money === winner.character.money, 'concurrencia')
    await rejects(a.deletePermanently(id, 2), 'INVALID_STATE')
    await rejects(a.setActiveCharacterId('missing'), 'NOT_FOUND')
    await a.setActiveCharacterId(id)
    check(await b.getActiveCharacterId() === id, 'selección')
    await a.moveToTrash(id, 2)
    check(await b.getActiveCharacterId() === null && !(await a.list()).length &&
      (await a.list('trash'))[0].revision === 3 && (await b.getById(id)).deletedAt, 'papelera')
    await rejects(a.setActiveCharacterId(id), 'INVALID_STATE')
    await rejects(a.save(input, null), 'DUPLICATE_ID')
    await rejects(a.save(input, 3), 'INVALID_STATE')
    await a.save({...input, id: 'other'}, null)
    await a.setActiveCharacterId('other')
    check((await a.restore(id, 3)).revision === 4 && await b.getActiveCharacterId() === 'other', 'restauración')
    await a.setActiveCharacterId(null)
    equal(await b.getActiveCharacterId(), null)
    await a.moveToTrash(id, 4)
    await rejects(a.deletePermanently(id, 3), 'REVISION_CONFLICT')
    await a.deletePermanently(id, 5)
    check(await b.getById(id) === null, 'borrado')
  },
  async retirement({repo, input, id, name}) {
    const stale = factory(name)
    await repo.save(input,null)
    const old = await stale.getById(id)
    await repo.moveToTrash(id,1)
    await repo.deletePermanently(id,2)
    equal(await snapshot(name), [[],[mark(id)],[true]])
    await rejects(repo.save({...input, money:99},null),'DUPLICATE_ID')
    for (const op of [() => stale.save(old.character,1), () => stale.moveToTrash(id,1),
      () => stale.restore(id,2), () => stale.deletePermanently(id,2), () => stale.setActiveCharacterId(id)])
      await rejects(op(),'NOT_FOUND')
    await repo.save({...input,id:'new'},null)
    equal(await repo.getById(id),null)
    await raw(name, (_,s) => { s.put(undefined,mark(id)) })
    await rejects(repo.save(input,null),'INVALID_DATA')
  },
  async copies({repo,input,id}) {
    const original = structuredClone(input)
    const pending = repo.save(input,null)
    function mutate(obj) {
      obj.identity.name = 'CAMBIO'
      obj.equipment.mainHand.damage = 'CAMBIO'
      obj.equipment.armor[0].durability = 0
      obj.inventory.length = 0
      obj.racialTraits[0].name = 'CAMBIO'
      obj.ruleModifiers.penalty = 123
      obj.talents.push({})
      obj.miracles.push({})
      obj.masteries.push({})
    }
    mutate(input)
    mutate((await pending).character)
    mutate((await repo.getById(id)).character)
    mutate((await repo.list())[0].character)
    equal((await repo.getById(id)).character,original)
    await repo.moveToTrash(id,1)
    const restored = await repo.restore(id,2)
    equal(restored.deletedAt,null)
    equal(restored.character,original)
    equal(await repo.getById(id),restored)
  },
  async corruption({repo,input,name,id}) {
    const valid = await repo.save(input,null)
    const bad = await repo.save({...input,id:'bad'},null)
    for (const patch of [{schemaVersion:3},{revision:0},{updatedAt:'bad'},
      {character:{id:'bad'}},{character:{...bad.character,inventory:[null]}}]) {
      const record = {...bad, deletedAt:bad.createdAt,...patch}
      await raw(name,c => { c.put(record) })
      const error = await rejects(repo.list(),'INVALID_DATA')
      check(error.errors[0].path.includes('"bad"'),'clave corrupta')
      await rejects(repo.list('trash'),'INVALID_DATA')
      await rejects(repo.getById('bad'),'INVALID_DATA')
      await rejects(repo.save(bad.character,1),'INVALID_DATA')
      equal(await repo.getById(id),valid)
      equal(await raw(name,c => [c.get('bad')]),[record])
    }
  },
  async selection({repo,input,id,name}) {
    await repo.save(input,null)
    await repo.save({...input,id:'trash'},null)
    await repo.moveToTrash('trash',1)
    for (const value of [undefined,0,' ',null,'lost','trash']) {
      await raw(name,(_,s) => { s.put(value,selected) })
      const orphan = ['lost','trash'].includes(value)
      await rejects(repo.getActiveCharacterId(),orphan?'INVALID_STATE':'INVALID_DATA')
      if (!orphan) await rejects(repo.moveToTrash(id,1),'INVALID_DATA')
      await repo.setActiveCharacterId(null)
      equal(await repo.getActiveCharacterId(),null)
      equal((await repo.getById(id)).revision,1)
    }
  },
  async overflow({repo,input,id,name}) {
    const record = await repo.save(input,null)
    const max = Number.MAX_SAFE_INTEGER
    await raw(name,c => { c.put({...record,revision:max}) })
    await repo.setActiveCharacterId(id)
    const before = await snapshot(name)
    await rejects(repo.moveToTrash(id,max),'INVALID_DATA')
    equal(await snapshot(name),before)
  },
  async rollback({repo,input,id,name}) {
    await repo.save(input,null)
    await repo.setActiveCharacterId(id)
    async function fail(method, operation, asyncError) {
      const before = await snapshot(name)
      const proto = IDBObjectStore.prototype
      const old = proto[method]
      proto[method] = function(...args) {
        if (this.name !== 'characters') return old.apply(this,args)
        if (asyncError) return this.add(inputRecord)
        throw new DOMException('Cuota simulada','QuotaExceededError')
      }
      try {
        const error = await rejects(operation(),'STORAGE_ERROR')
        equal(error.cause.name,asyncError?'ConstraintError':'QuotaExceededError')
      } finally { proto[method] = old }
      equal(await snapshot(name),before)
    }
    const inputRecord = await repo.getById(id)
    await fail('put',()=>repo.save({...input,money:43},1))
    await fail('put',()=>repo.moveToTrash(id,1),true)
    await repo.moveToTrash(id,1)
    await fail('delete',()=>repo.deletePermanently(id,2))
    await fail('delete',()=>repo.deletePermanently(id,2),true)
    await repo.deletePermanently(id,2)
  },
  async migration({repo,name,input,id}) {
    const record = await factory(crypto.randomUUID()).save(input,null)
    const db = await legacy(name,record)
    db.close()
    const trashed = {...record,character:{...input,id:'old'},revision:7,deletedAt:record.updatedAt}
    await raw(name,c => { c.put(trashed) })
    const before = await snapshot(name)
    equal(await repo.getById(id),record)
    equal(await repo.getActiveCharacterId(),id)
    equal(await snapshot(name),before)
    equal(await repo.list('trash'),[trashed])
    const upgraded = await open(name)
    equal(upgraded.version,3)
    upgraded.close()
    try { await open(name,1); throw Error('V1 abierta') } catch(e) { equal(e.name,'VersionError') }
    try { await open(name,2); throw Error('V2 abierta') } catch(e) { equal(e.name,'VersionError') }
    ;(await open(name,4)).close()
    await rejects(repo.list(),'STORAGE_ERROR')
    equal(await snapshot(name),before)
  },
  async barrier({repo,name,input,id}) {
    const record = await factory(crypto.randomUUID()).save(input,null)
    const held = await open(name,2,db=>{
      db.createObjectStore('characters',{keyPath:'character.id'}).put(record)
      db.createObjectStore('settings').put(id,selected)
    })
    try { await rejects(repo.list(),'STORAGE_ERROR') }
    finally { held.close() }
    equal(await repo.getById(id),record)
    try { await open(name,2); throw Error('Cliente V2 admitido') } catch(e) { equal(e.name,'VersionError') }
    const {convert,pieces}=await import('/src/features/character/conversion.ts')
    const {saveSession}=await import('/src/infrastructure/local/character-repository.ts')
    const v2=convert(input,pieces(input).map((_,i)=>({source:'extra',newId:'unit-'+i})))
    check(typeof v2==='object','conciliación')
    await rejects(saveSession(v2,1,name,input),'INVALID_STATE')
    const saved=await saveSession(v2,1,name,input,record)
    equal(saved.schemaVersion,2)
    equal(saved.createdAt,record.createdAt)
    equal(await repo.getById(id),saved)
    await rejects(saveSession(input,2,name,v2),'INVALID_STATE')
    await rejects(saveSession(v2,1,name,input),'REVISION_CONFLICT')
    await repo.moveToTrash(id,2)
    const restored=await repo.restore(id,3)
    equal(restored.character,v2)
    equal(restored.schemaVersion,2)
    equal(restored.revision,4)
  },
  async failedMigration({repo,name,input}) {
    const record = await factory(crypto.randomUUID()).save(input,null)
    ;(await legacy(name,record,true)).close()
    const before = await snapshot(name)
    await rejects(repo.list(),'STORAGE_ERROR')
    ;(await open(name,1)).close()
    equal(await snapshot(name),before)
  },
  async versionChange({repo,name,input}) {
    // Mantener una conexión del adaptador abierta tras complete para aislar
    // el cierre por versionchange del cierre normal de finally.
    const close = IDBDatabase.prototype.close
    let retained
    IDBDatabase.prototype.close = function() { retained = this }
    try { await repo.save(input,null) }
    finally { IDBDatabase.prototype.close = close }
    check(retained?.name === name,'conexión de la operación')
    let changed = false
    retained.addEventListener('versionchange', () => { changed = true })
    try {
      await new Promise((resolve,reject) => {
        const upgrade = indexedDB.open(name,4)
        upgrade.onblocked = () => reject(Error('versionchange no liberó la conexión'))
        upgrade.onerror = () => reject(upgrade.error)
        upgrade.onsuccess = () => { upgrade.result.close(); resolve() }
      })
      check(changed,'falta versionchange')
    } finally { retained.close() }
  },
  async blocked({repo,name,input,id}) {
    const record = await factory(crypto.randomUUID()).save(input,null)
    const db = await legacy(name,record)
    try { await rejects(repo.save({...input,money:123},1),'STORAGE_ERROR') }
    finally { db.close() }
    ;(await open(name,1)).close()
    equal(await repo.getById(id),record)
  },
  async queued({repo,name,input}) {
    const record = await factory(crypto.randomUUID()).save(input,null)
    const db = await legacy(name,record)
    const pending = open(name,2)
    try { await rejects(repo.save({...input,id:'late'},null),'STORAGE_ERROR') }
    finally { db.close(); (await pending).close() }
    equal(await repo.getById('late'),null)
  },
}

export async function run(key, input) {
  const name = crypto.randomUUID()
  try { await cases[key]({repo:factory(name),name,input,id:input.id}) }
  catch(e) { throw e instanceof Error ? e : Error(JSON.stringify(e)) }
}
