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

test('F03-T08.B · 008 021 035 039 047 050 052 · rescate aislado',async t=>{
  const url = await origin(t)
  await session(profile(t),async tab=>{
    const p = await tab(url)
    await p('('+setup+')('+JSON.stringify(wololo)+')')
    const run = fn=>p('('+fn+')()')
    assert.equal(await run(async()=>{
      const { localRecovery, rescueGuard } = await import('/src/infrastructure/local/recovery.ts')
      const { createIndexedDbCharacterRepository } = await import('/src/infrastructure/local/character-repository.ts')
      const { createSession } = await import('/src/application/session.ts')
      const { createDownloads } = await import('/src/infrastructure/browser/files.ts')
      const { productionKey } = await import('/src/application/creation/coordinator.ts')
      const db = await seed('rescue',2,true)
      const put = (store,...args)=>request(db.transaction(store,'readwrite').objectStore(store).put(...args))
      const row = await request(db.transaction('characters').objectStore('characters').get('ok'))
      row.character.id='second'
      await put('characters',row)
      const s=createSession(()=>normal('rescue'),()=>{throw Error('save')})
      await s.start()
      const manager=s.rescue(localRecovery('rescue'),rescueGuard(()=>false))
      const preview=(id='second')=>manager.preview({id,revision:7})
      const copy=async()=>manager.prepare(await preview())
      Object.assign(window,{db,put,row,s,manager,preview,copy,productionKey,
        downloads:createDownloads(manager.prepare),code:e=>e.code})
      return createIndexedDbCharacterRepository('rescue').list().catch(code)
    }),'INVALID_DATA')
    const before=await p("snapshot('rescue')")
    assert.equal(await p('s.snapshot().status'),'error')
    assert.deepEqual(await p("(async()=>{const out=[]; for(const id of ['trash','future','secret','collision','bad-mark','retired','broken']) out.push(await preview(id).catch(code));return out})()"),
      Array(7).fill('ER08-035'))
    const bytes=await p('copy().then(file=>Array.from(file.bytes()))')
    const { deserialize }=await import('../src/application/exchange/codec.ts')
    assert.deepEqual(deserialize(Uint8Array.from(bytes)).document.records,
      [before[1][1].find(r=>r.character.id==='second')])
    assert.equal(await run(async()=>{
      sessionStorage.setItem(productionKey,'{"version":99}')
      const error=await preview().catch(code)
      if (!sessionStorage.getItem(productionKey)) throw Error('draft')
      sessionStorage.removeItem(productionKey)
      return error
    }),'ER08-021')
    assert.deepEqual(await run(async()=>{
      const {startAttempt}=await import('/src/application/creation/temporary.ts')
      const a=startAttempt('new',{kind:'empty'})
      const results=[]
      for(const uncertain of [false,true]){
        const original=JSON.stringify({...a,uncertain})
        sessionStorage.setItem(productionKey,original)
        results.push(await preview().catch(code),sessionStorage.getItem(productionKey)===original)
      }
      sessionStorage.removeItem(productionKey)
      return results
    }),['ER08-018',true,'ER08-022',true])
    const heap=async()=>{
      await p.command('HeapProfiler.collectGarbage',{})
      return (await p.command('Runtime.getHeapUsage')).usedSize
    }
    const start=await heap()
    const elapsed=await run(async()=>{
      const start=performance.now()
      for(let i=0;i<20;i++) await copy()
      manager.cancel()
      return performance.now()-start
    })
    const delta=await heap()-start
    t.diagnostic('20 rescates · '+elapsed+' ms · Δ heap '+delta+' bytes')
    assert.ok(delta<4*1024**2)
    assert.deepEqual(await p("snapshot('rescue')"),before)
    assert.deepEqual(await run(async()=>{
      const result=[]
      for(const change of [{revision:8},{deletedAt:row.createdAt},{updatedAt:'2026-02-01T00:00:00Z'},
        {character:{...row.character,identity:{...row.character.identity,name:'Otro'}}}]){
        const intent=await preview()
        await put('characters',{...row,...change})
        result.push(await manager.prepare(intent).catch(code))
        await put('characters',row)
      }
      const intent=await preview()
      await put('settings','broken','activeCharacterId')
      result.push(await manager.prepare(intent).catch(code))
      await put('settings','secret','activeCharacterId')
      const marked=await preview()
      await put('settings',true,['retiredCharacterId','second','extra'])
      result.push(await manager.prepare(marked).catch(code))
      await request(db.transaction('settings','readwrite').objectStore('settings').delete(['retiredCharacterId','second','extra']))
      return result
    }),Array(6).fill('ER08-035'))
    assert.deepEqual(await run(async()=>{
      let revoked=0
      const revoke=URL.revokeObjectURL
      URL.revokeObjectURL=url=>{ revoked++; revoke.call(URL,url) }
      await downloads.replace(await preview())
      await s.resume()
      db.close()
      return [revoked,await preview().catch(code)]
    }),[1,'ER08-039'])
    assert.deepEqual(await p("snapshot('rescue')"),before)
  })
})

test('F03-T08.B · 018 022 035 051 · reserva, cancelación y generación',async()=>{
  const {createSession}=await import('../src/application/session.ts')
  const row={character:wololo,revision:7}
  const ref={id:wololo.id,revision:7}
  const delay=Promise.withResolvers()
  let writes=0
  const s=createSession(async()=>row,async()=>{writes++;return delay.promise})
  await s.start()
  let guard='idle'
  let read=Promise.withResolvers()
  const port={captureAvailable:()=>read.promise}
  const manager=s.rescue(port,()=>guard)
  const pending=manager.preview(ref)
  s.dispatch({type:'SET_HEALTH',value:1})
  assert.equal(s.hasChanges(),false)
  await assert.rejects(s.rescue(port,()=>guard).preview(ref),{code:'BUSY'})
  manager.cancel()
  await assert.rejects(pending,{code:'CANCELLED'})
  const next=manager.preview(ref)
  guard='uncertain'
  read.resolve({})
  await assert.rejects(next,{code:'ER08-022'})
  guard='idle'
  s.dispatch({type:'SET_HEALTH',value:1})
  await assert.rejects(manager.preview(ref),{code:'ER08-018'})
  assert.equal(writes,0)
  const saving=s.flush()
  await assert.rejects(manager.preview(ref),{code:'ER08-018'})
  delay.resolve({...row,character:s.snapshot().character,revision:8})
  await saving
  await assert.rejects(manager.preview(ref),{code:'ER08-035'})
  assert.equal(writes,1)
  read=Promise.withResolvers()
  const last=s.rescue(port,()=>guard).preview({...ref,revision:8})
  await s.dispose()
  await assert.rejects(last,{code:'CANCELLED'})
})

test('F03-T08.B · 029 036 048 049 · compatibilidad y límites individuales',async()=>{
  const {readFileSync}=await import('node:fs')
  const {createSession}=await import('../src/application/session.ts')
  const {deserialize}=await import('../src/application/exchange/codec.ts')
  const record=JSON.parse(readFileSync(new URL('./fixtures/exchange/full.json',import.meta.url))).records[0]
  const {character,revision}=record
  const ref={id:character.id,revision}
  const s=createSession(async()=>null)
  await s.start()
  const manager=s.rescue({captureAvailable:async()=>structuredClone({record,selection:'none'})},()=>'idle')
  Object.assign(character.inventory[0],{quantity:0,equippedQuantity:0})
  character.identity.name='<b>literal</b>'
  const intent=await manager.preview(ref)
  assert.ok(intent.zeroQuantity>0)
  assert.equal(intent.name,character.identity.name)
  const file=await manager.prepare(intent)
  assert.deepEqual(deserialize(file.bytes()).document.records,[record])
  await assert.rejects(manager.prepare(intent),{code:'ER08-035'})
  character.constructor='invalid'
  await assert.rejects(manager.preview(ref),{code:'ER08-029'})
  delete character.constructor
  character.identity.name='x'.repeat(4*1024**2)
  await assert.rejects(manager.preview(ref),{code:'ER08-036'})
})

async function rescueFixture(t){
  const {readFileSync}=await import('node:fs')
  const {createSession}=await import('../src/application/session.ts')
  const {verifySnapshot}=await import('../src/application/exchange/export.ts')
  const {deserialize}=await import('../src/application/exchange/codec.ts')
  const record=JSON.parse(readFileSync(new URL('./fixtures/exchange/full.json',import.meta.url))).records[0]
  const ref={id:record.character.id,revision:record.revision}
  const save=t.mock.fn()
  const s=createSession(async()=>null,save)
  await s.start()
  const manager=s.rescue({captureAvailable:async()=>structuredClone({record,selection:'none'})},()=>'idle')
  t.after(()=>s.dispose())
  return {record,ref,manager,save,verifySnapshot,deserialize}
}

for (const [target, method, stage, matches] of [
  [TextEncoder.prototype, 'encode', 'codificación', input=>input.startsWith('"')],
  [TextEncoder.prototype, 'encode', 'codificación final', input=>input.startsWith('{')],
  [JSON, 'stringify', 'serialización de cadena', (input,_,record)=>input===record.character.identity.name],
  [Array.prototype, 'join', 'ensamblado del documento', (sep,parts)=>sep===',' && parts[0]?.startsWith?.('"format":')],
  [Array.prototype, 'join', 'ensamblado de lista', (sep,parts)=>sep===',' && parts[0]?.startsWith?.('{')],
  [TextDecoder.prototype, 'decode', 'decodificación'],
  [JSON, 'parse', 'cadena JSON', input=>input.startsWith('"')],
  [JSON, 'parse', 'documento JSON', input=>input.startsWith('{')],
]) test('AUD-B-01 · CA08-036 · fallo de asignación en '+stage+' y reintento',async t=>{
  const {record,ref,manager,save,verifySnapshot,deserialize}=await rescueFixture(t)
  // MockTracker.method no admite Array.prototype como destino.
  const original=target[method]
  t.after(()=>{ target[method]=original })
  let hits=0
  function failAllocation(){
    assert.equal(target[method],original)
    target[method]=function(...args){
      if(matches && !matches(args[0],this,record)) return original.apply(this,args)
      hits++
      target[method]=original
      throw new RangeError('allocation failed')
    }
  }
  const code=error=>error.code
  failAllocation()
  const preview=await manager.preview(ref).catch(code)
  const intent=await manager.preview(ref)
  failAllocation()
  const prepare=await manager.prepare(intent).catch(code)
  await assert.rejects(manager.prepare(intent),{code:'ER08-035'})
  failAllocation()
  assert.throws(()=>verifySnapshot('character',[record],()=>new Date(),new AbortController().signal),
    {code:'ER07-18'})
  const file=await manager.prepare(await manager.preview(ref))
  assert.deepEqual(deserialize(file.bytes()).document.records,[record])
  if(method==='decode'){
    failAllocation()
    assert.throws(()=>deserialize(file.bytes()),{code:'ER07-06'})
    assert.throws(()=>deserialize(Uint8Array.of(0xff)),{code:'ER07-06'})
  }
  assert.equal(hits,method==='decode'?4:3)
  assert.equal(save.mock.callCount(),0)
  assert.deepEqual({preview,prepare},{preview:'ER08-036',prepare:'ER08-036'})
})

test('AUD-B-01 · un reloj inválido no es un fallo de asignación',async()=>{
  const {verifySnapshot}=await import('../src/application/exchange/export.ts')
  assert.throws(()=>verifySnapshot('character',[],()=>new Date(NaN),new AbortController().signal,'recovery'),
    {code:'ER07-18'})
})

for (const [stage, alter] of [
  ['validación', row=>{ row.revision=0 }],
  ['equivalencia', row=>{ row.character.identity.name+='!' }],
]) test('AUD-B-01 · '+stage+' en relectura no es agotamiento de recursos',async t=>{
  const {record,ref,manager,deserialize}=await rescueFixture(t)
  const parse=JSON.parse
  const mock=t.mock.method(JSON,'parse',text=>{
    const value=parse(text)
    if(text.startsWith('{')){
      mock.mock.restore()
      alter(value.records[0])
    }
    return value
  })
  await assert.rejects(manager.preview(ref),{code:'ER08-029'})
  assert.equal(JSON.parse,parse)
  const file=await manager.prepare(await manager.preview(ref))
  assert.deepEqual(deserialize(file.bytes()).document.records,[record])
})
