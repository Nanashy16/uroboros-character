import test from 'node:test'
import assert from 'node:assert/strict'
import { origin, profile, session } from './helpers/chrome.mjs'
import { wololo } from '../src/fixtures/wololo.ts'

async function setup(input) {
  const { localRecovery } = await import('/src/infrastructure/local/recovery.ts')
  const { loadSession } = await import('/src/infrastructure/local/character-repository.ts')
  const request = r => new Promise((resolve,reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  const stamp = '2026-01-01T00:00:00Z'
  const row = (id, patch) => ({ character: {...input,id}, schemaVersion:1, revision:7,
    createdAt:stamp, updatedAt:stamp, deletedAt:null, ...patch })
  async function seed(name,version,mixed=false) {
    const r = indexedDB.open(name,version)
    r.onupgradeneeded = () => {
      const c = r.result.createObjectStore('characters',{keyPath:'character.id'})
      const s = r.result.createObjectStore('settings',{autoIncrement:name==='shape'})
      c.add(row('ok'))
      c.add(row('trash',{deletedAt:stamp}))
      if (!mixed) return
      c.add(row('secret',{createdAt:'2026-02-30T00:00:00Z'}))
      c.add({character:{id:'broken'}})
      c.add(row('future',{schemaVersion:2}))
      c.add(row('collision'))
      c.add(row('bad-mark'))
      s.add('secret','activeCharacterId')
      s.add('pending','firstInstall')
      s.add(null,'unknown')
      for (const id of ['retired','collision','bad-mark'])
        s.add(id !== 'bad-mark',['retiredCharacterId',id])
    }
    return request(r)
  }
  async function snapshot(name) {
    const db = await request(indexedDB.open(name))
    const tx = db.transaction(['characters','settings'])
    const values = await Promise.all(['characters','settings'].map(async key => {
      const store = tx.objectStore(key)
      return Promise.all([request(store.getAllKeys()),request(store.getAll())])
    }))
    db.close()
    return [db.version,...values]
  }
  Object.assign(window,{ seed, snapshot, request, normal:name=>loadSession(undefined,name),
    inspect:name=>localRecovery(name).inspect() })
}

test('F03-T08.A · Chrome aislado', {timeout:90000}, async t=>{
  const url = await origin(t)
  await session(profile(t),async tab=>{
    const page = await tab(url)
    await page('('+setup+')('+JSON.stringify(wololo)+')')
    const run = fn=>page('('+fn+')()')
    await t.test('041 · ausencia y bienvenida 0→2',async()=>{
      const databases = 'indexedDB.databases()'
      const before = await page(databases)
      assert.deepEqual(await page("inspect('fresh')"),{status:'incomplete',reason:'missing'})
      assert.deepEqual(await page(databases),before)
      assert.equal(await page("normal('fresh')"),'new')
      assert.deepEqual(await page("snapshot('fresh')"),[2,[[],[]],[['firstInstall'],['pending']]])
      assert.equal((await page("inspect('fresh')")).firstInstall,'pending')
    })
    await t.test('001 006 007 009 010 045 · inventario mixto',async()=>{
      await run(async()=>{(await seed('mixed',2,true)).close()})
      const before = await page("snapshot('mixed')")
      assert.deepEqual(await page("inspect('mixed')"),{
        status:'complete', available:[{id:'ok',revision:7}], selection:'invalid',
        configurationErrors:2, firstInstall:'invalid',
        counts:{available:1,trash:1,invalid:2,future:1,retired:1,conflict:2},
      })
      assert.deepEqual(await page("snapshot('mixed')"),before)
    })
    await t.test('011 · interrupción en segundo cursor y permiso denegado',async()=>{
      const before = await page("snapshot('mixed')")
      const errors = await run(async()=>{
        const cursor = IDBCursor.prototype.continue
        try {
          IDBCursor.prototype.continue = function(){
            if (this.source.name === 'settings') throw Error('secret')
            return cursor.call(this)
          }
          const interrupted = await inspect('mixed')
          indexedDB.open = ()=>{throw new DOMException('secret','SecurityError')}
          return [interrupted,await inspect('mixed')]
        } finally { IDBCursor.prototype.continue = cursor; delete indexedDB.open }
      })
      assert.deepEqual(errors,Array(2).fill({status:'incomplete',reason:'read'}))
      assert.deepEqual(await page("snapshot('mixed')"),before)
    })
    await t.test('016 031 042 044 046 · bloqueo, aborto, concurrencia y reapertura',async()=>{
      await page("seed('old',1).then(db=>{window.held=db})")
      const before = await page("snapshot('old')")
      assert.deepEqual(await page("inspect('old')"),{status:'blocked',reason:'blocked'})
      await page('held.close()')
      assert.deepEqual(await page("inspect('old')"),{status:'incompatible',reason:'legacy'})
      assert.equal(await run(async()=>{
        const open = indexedDB.open.bind(indexedDB)
        indexedDB.open = (...args)=>{
          const r = open(...args)
          r.addEventListener('upgradeneeded',()=>r.transaction.abort())
          return r
        }
        try { await normal('old') } catch(e) { return e.cause.name }
        finally { delete indexedDB.open }
      }),'AbortError')
      assert.deepEqual(await page("snapshot('old')"),before)
      assert.deepEqual(await run(async()=>{
        const db = await request(indexedDB.open('old',1))
        let changed = false
        db.onversionchange = ()=>{ changed=true; db.close() }
        await Promise.all([normal('old'),normal('old')])
        try { await request(indexedDB.open('old',1)) } catch(e) { return [changed,e.name] }
      }),[true,'VersionError'])
      for(let i=0;i<2;i++){
        const view = await page("inspect('old')")
        assert.equal(view.firstInstall,'absent')
        assert.equal(view.counts.retired,0)
        assert.deepEqual(await page("snapshot('old')"),[2,...before.slice(1)])
      }
    })
    await t.test('001 009 · destino ausente y presupuesto agotado',async()=>{
      await run(async()=>{
        const db = await seed('limits',2)
        await request(db.transaction('settings','readwrite').objectStore('settings').add('lost','activeCharacterId'))
        db.close()
      })
      assert.equal((await page("inspect('limits')")).selection,'missing')
      await run(async()=>{
        const db = await request(indexedDB.open('limits'))
        await request(db.transaction('settings','readwrite').objectStore('settings').put('x'.repeat(4000001),'activeCharacterId'))
        db.close()
      })
      assert.deepEqual(await page("inspect('limits')"),{status:'incomplete',reason:'budget'})
    })
    await t.test('028 037 · versión superior y estructura incorrecta',async()=>{
      for(const [name,reason] of [['higher','newer'],['shape','structure']]){
        await page(`seed('${name}',${name==='higher'?3:2}).then(db=>{
          db.close()
        })`)
        const before = await page(`snapshot('${name}')`)
        assert.deepEqual(await page(`inspect('${name}')`),{status:'incompatible',reason})
        assert.deepEqual(await page(`snapshot('${name}')`),before)
      }
    })
  })
})

// AUD-A-01. Abrir sin versión evita que la propia comprobación actualice V1.
async function migrationCase(input, variant) {
  const name = crypto.randomUUID()
  const create = indexedDB.open(name,1)
  create.onupgradeneeded = () => {
    const db = create.result
    const stamp = '2026-03-01T10:00:00Z'
    if (variant !== 'missing characters') {
      const c = db.createObjectStore('characters',{
        keyPath:variant === 'character path' ? ['character.id'] : 'character.id',
        autoIncrement:variant === 'character increment',
      })
      if (variant === 'character index') c.createIndex('byRevision','revision')
      for (const id of ['one','two'])
        c.add({character:{...input,id},schemaVersion:1,revision:7,createdAt:stamp,
          updatedAt:stamp,deletedAt:id === 'one' ? null : stamp})
    }
    if (variant !== 'missing settings') {
      const s = db.createObjectStore('settings',{
        keyPath:variant === 'settings path' ? 'key' : null,
        autoIncrement:variant === 'settings increment',
      })
      if (variant === 'settings index') s.createIndex('byTag','tags',{multiEntry:true,unique:true})
      for (const [key,value] of [['firstInstall','done'],['activeCharacterId','one'],
        [['metadata',1],{tags:['A','B'],note:null}]]) {
        if (s.keyPath) s.add({key,value})
        else s.add(value,key)
      }
    }
    if (variant === 'extra store') db.createObjectStore('extra').add({flag:true},42)
  }
  ;(await request(create)).close()

  async function snapshotAll() {
    const db = await request(indexedDB.open(name))
    try {
      const names = [...db.objectStoreNames]
      const tx = db.transaction(names)
      // Esperar al cierre efectivo de la lectura antes de solicitar el upgrade.
      const completed = new Promise(resolve=>{ tx.oncomplete = resolve; tx.onabort = resolve })
      const entries = source => new Promise((resolve,reject)=>{
        const rows = []
        const r = source.openCursor()
        r.onerror = ()=>reject(r.error)
        r.onsuccess = ()=>{
          const cursor = r.result
          if (!cursor) return resolve(rows)
          rows.push([cursor.key,cursor.primaryKey,cursor.value])
          cursor.continue()
        }
      })
      const stores = await Promise.all(names.map(async name=>{
        const store = tx.objectStore(name)
        const indexes = [...store.indexNames].map(async name=>{
          const index = store.index(name)
          return {name,keyPath:index.keyPath,unique:index.unique,multiEntry:index.multiEntry,
            entries:await entries(index)}
        })
        return {name,keyPath:store.keyPath,autoIncrement:store.autoIncrement,
          entries:await entries(store),indexes:await Promise.all(indexes)}
      }))
      await completed
      if (tx.error) throw tx.error
      return {version:db.version,stores}
    } finally { db.close() }
  }

  const before = await snapshotAll()
  let outcome = 'opened'
  try { await normal(name) } catch (error) {
    if (error.cause?.reason === 'blocked') throw error.cause
    outcome = error.code
  }
  return {before,after:await snapshotAll(),outcome}
}

test('AUD-A-01 · CA08-042/043 · conservación física de V1',async t=>{
  const url = await origin(t)
  await session(profile(t),async tab=>{
    const page = await tab(url)
    await page('('+setup+')('+JSON.stringify(wololo)+')')
    for (const variant of ['character index','settings index','missing characters','missing settings',
      'extra store','character path','settings path','character increment','settings increment','valid']) {
      await t.test(variant,async()=>{
        const {before,after,outcome} = await page('('+migrationCase+')(...'+JSON.stringify([wololo,variant])+')')
        assert.equal(before.version,1)
        const valid = variant === 'valid'
        assert.equal(after.version,valid ? 2 : 1)
        assert.deepEqual(after.stores,before.stores)
        assert.equal(outcome,valid ? 'opened' : 'STORAGE_ERROR')
      })
    }
  })
})
