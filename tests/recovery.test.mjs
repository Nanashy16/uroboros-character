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

async function correctionSetup() {
  const {createSession}=await import('/src/application/session.ts')
  const {localRecovery,rescueGuard}=await import('/src/infrastructure/local/recovery.ts')
  const {productionKey}=await import('/src/application/creation/coordinator.ts')
  const key='activeCharacterId'
  async function change(name,action) {
    const db=await request(indexedDB.open(name))
    const tx=db.transaction(['characters','settings'],'readwrite')
    const c=tx.objectStore('characters'), s=tx.objectStore('settings')
    const row=await request(c.get(String(action).startsWith('trash-')?'trash':'ok'))
    switch(action) {
      case 'none': s.delete(key); break
      case 'target-corrupt': row.character.id='gone'; c.put({...row,revision:0}); break
      case 'target-future': row.character.id='gone'; c.put({...row,schemaVersion:2}); break
      case 'future': c.put({...row,schemaVersion:2}); break
      case 'invalid': c.put({...row,revision:0}); break
      case 'unknown': s.put(1,'other'); break
      case 'pending': s.put('pending','firstInstall'); break
      case 'collision': s.put(true,['retiredCharacterId','trash']); break
      case 'mark': s.put(true,['retiredCharacterId','gone']); break
      case 'unmark': s.delete(['retiredCharacterId','retired']); break
      case 'return': row.character.id='gone'; c.put(row); break
      case 'restore': row.character.id='trash'; c.put(row); break
      case 'edit': c.put({...row,revision:8}); break
      case 'trash-edit': c.put({...row,revision:8}); break
      case 'older': c.put({...row,revision:6}); break
      case 'trash-content':
      case 'content': row.character.identity.name='Cambio'; c.put(row); break
      case 'extra-mark': s.put(true,['retiredCharacterId','other']); break
      case 'extra-row': row.character.id='added'; c.put({...row,revision:99}); break
      case 'mixed': c.put({...row,revision:8}); s.delete('firstInstall'); break
      case 'config': s.delete('firstInstall'); break
      default: s.put(action,key)
    }
    await new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=reject})
    db.close()
  }
  async function begin(name,id='gone',fault='') {
    const db=await seed(name,2)
    const s=db.transaction('settings','readwrite').objectStore('settings')
    s.put('done','firstInstall')
    s.put(true,['retiredCharacterId','retired'])
    await request(s.put(id,key))
    db.close()
    const port=localRecovery(name)
    const model=createSession(()=>normal(name),()=>{throw Error('save')})
    await model.start()
    const clear=port.clearOrphan
    port.clearOrphan=async(...args)=>{
      window.calls++
      const result=await clear(...args)
      if(fault==='lost') throw Error('lost')
      return result
    }
    const manager=model.correction(port,rescueGuard(()=>window.editor))
    Object.assign(window,{manager,model,calls:0,deletes:0,writes:0,editor:false})
    window.prepare=async()=>window.intent=await manager.prepare()
    window.confirmIntent=()=>manager.confirm(window.intent,async()=>{
      if(fault==='refresh') throw Error('list')
    })
  }
  const remove=IDBObjectStore.prototype.delete
  IDBObjectStore.prototype.delete=function(k){
    if(k===key) window.deletes++
    if(window.fault==='editor') window.editor=true
    if(window.fault==='quota') throw new DOMException('quota','QuotaExceededError')
    if(window.fault==='abort') {this.transaction.abort();throw Error('abort')}
    const r=remove.call(this,k)
    if(window.fault==='late') r.addEventListener('success',()=>this.transaction.abort())
    return r
  }
  const transact=IDBDatabase.prototype.transaction
  IDBDatabase.prototype.transaction=function(stores,mode){
    if(mode==='readwrite') window.writes++
    return transact.call(this,stores,mode)
  }
  Object.assign(window,{begin,change,productionKey})
}

// Vencer cada reloj después de encolar un avance real. La lectura de barrera
// espera el fin de las transacciones sin depender de pausas del navegador.
async function expireScans(store){
  const timer=window.setTimeout, advance=IDBCursor.prototype.continue, close=IDBDatabase.prototype.close
  const expired=[], seen=new Set()
  let fire, closes=0, aborts=0, late=0, dbName
  try {
    window.setTimeout=(fn,ms,...args)=>{
      if(ms===30000) fire=fn
      return timer(fn,ms,...args)
    }
    IDBDatabase.prototype.close=function(){closes++;return close.call(this)}
    IDBCursor.prototype.continue=function(...args){
      const tx=this.source.transaction
      if(seen.has(tx)) late++
      const result=advance.apply(this,args)
      if(this.source.name===store && !seen.has(tx)){
        seen.add(tx)
        dbName=tx.db.name
        expired.push(tx.mode)
        tx.addEventListener('abort',()=>aborts++)
        fire()
      }
      return result
    }
    const {status,code}=await window.confirmIntent()
    const closedAtReturn=closes
    const db=await request(indexedDB.open(dbName))
    try {await request(db.transaction(['characters','settings'],'readwrite').objectStore('settings').count())}
    finally {db.close()}
    return {status,code,expired,closes:closedAtReturn,aborts,late,calls:window.calls,deletes:window.deletes}
  } finally {
    window.setTimeout=timer
    IDBCursor.prototype.continue=advance
    IDBDatabase.prototype.close=close
  }
}

test('F03-T08.C · dos pestañas y reinicio',async t=>{
  const dir=profile(t), url=await origin(t)
  const init=async page=>{
    await page('('+setup+')('+JSON.stringify(wololo)+')')
    await page('('+correctionSetup+')()')
    return page
  }
  const persisted=new Map()
  await session(dir,async tab=>{
    const a=await init(await tab(url)), b=await init(await tab(url))
    const snap=name=>a("snapshot('"+name+"')")
    for(const [id,reason,fault,code] of [
      ['gone','missing',''],['trash','trash','refresh','ER08-032'],['retired','retired','lost','ER08-017'],
    ]) await t.test('002 003 005 017 032 040 053 '+reason,async()=>{
      await a("begin('"+id+"','"+id+"','"+fault+"')")
      const before=await snap(id)
      assert.deepEqual(await a('prepare()'),{id,reason,generation:0})
      assert.equal((await a('manager.confirm({...intent})')).status,'blocked')
      const [result,again]=await a('Promise.all([confirmIntent(),confirmIntent()])')
      assert.equal(again.code,'ER08-040')
      assert.equal(result.status,fault==='lost'?'uncertain':'confirmed')
      assert.equal(result.code,code)
      if(fault==='lost') assert.equal(result.observed.selection,'none')
      assert.equal((await a('confirmIntent()')).status,'blocked')
      assert.deepEqual(await a('[calls,deletes,writes]'),[1,1,1])
      const [keys,values]=before[2], index=keys.indexOf('activeCharacterId')
      assert.ok(index>=0)
      keys.splice(index,1); values.splice(index,1)
      assert.deepEqual(await snap(id),before)
      persisted.set(id,before)
    })
    for(const action of ['ok','none','   ',42,'target-corrupt','target-future','future','invalid','collision','unknown','pending'])
      await t.test('004 038 054 '+action,async()=>{
        const name='bad'+action
        await a("begin('"+name+"')")
        await b("change('"+name+"',"+JSON.stringify(action)+")")
        const before=await snap(name)
        const result=await a('prepare()')
        assert.equal(result.status,'blocked')
        if(action===42||action==='   ') assert.equal(result.code,'ER08-038')
        if(action==='none') assert.equal(result.code,'ER08-004')
        assert.equal(await a('writes'),0)
        assert.deepEqual(await snap(name),before)
      })
    const changes={
      edit:'newer', 'trash-edit':'newer', older:'older', content:'content', 'trash-content':'content',
      config:'configuration', mixed:'configuration', mark:'reason', unmark:'reason',
      'extra-mark':'retirements', 'extra-row':'records',
    }
    for(const action of ['other-id','none','return','restore','unknown','collision',...Object.keys(changes)])
      await t.test('019 020 056 '+action,async()=>{
        const name='race'+action
        const id=action==='restore'||action.startsWith('trash-')?'trash':action==='unmark'?'retired':'gone'
        await a("begin('"+name+"','"+id+"')")
        assert.equal((await a('prepare()')).id,id)
        await b("change('"+name+"','"+action+"')")
        const before=await snap(name)
        const result=await a('confirmIntent()')
        assert.equal(result.status,'blocked')
        if(action==='other-id') assert.equal(result.code,'ER08-020')
        if(action.endsWith('content')){
          const row=before[1][1].find(r=>r.character.id===(action==='content'?'ok':'trash'))
          assert.equal(row.character.identity.name,'Cambio')
          assert.equal(row.revision,7)
          assert.equal(result.inspection.counts.invalid,0)
          assert.equal(result.inspection.counts.available,1)
          assert.equal(result.inspection.counts.trash,1)
        }
        if(changes[action]){
          assert.equal(result.code,changes[action]==='newer'?'ER08-019':undefined)
          assert.equal(result.change,changes[action])
        }else assert.notEqual(result.code,'ER08-019')
        assert.deepEqual(await a('[calls,deletes,writes]'),[1,0,1])
        assert.deepEqual(await snap(name),before)
      })
    for(const [fault,code] of [['abort','012'],['quota','013'],['late','014'],['editor','014']])
      await t.test(code+' '+fault,async()=>{
        await a("begin('"+fault+"')")
        const before=await snap(fault)
        await a("window.fault='"+fault+"';prepare()")
        assert.deepEqual(await a('confirmIntent()'),{status:'aborted',code:'ER08-'+code})
        assert.equal((await a("window.editor=false;window.fault='';prepare()")).id,'gone')
        assert.deepEqual(await snap(fault),before)
      })
    for(const store of ['characters','settings']) await t.test('AUD-C-02 plazos en '+store,async()=>{
      const name='deadline'+store
      await a("begin('"+name+"')")
      const before=await snap(name)
      assert.equal((await a('prepare()')).id,'gone')
      const trace=await a('('+expireScans+')("'+store+'")')
      assert.deepEqual(trace,{status:'uncertain',code:'ER08-017',expired:['readwrite','readonly'],
        closes:2,aborts:2,late:0,calls:1,deletes:0})
      assert.deepEqual(await snap(name),before)
      assert.equal((await a('prepare()')).id,'gone')
    })
    await t.test('054 lectura incompleta antes y durante el envío',async()=>{
      await a("begin('broken-read')")
      const before=await snap('broken-read')
      const fail="window.cursor=IDBCursor.prototype.continue;IDBCursor.prototype.continue=()=>{throw Error('read')}"
      const reset='IDBCursor.prototype.continue=window.cursor'
      await a(fail)
      assert.equal((await a('prepare()')).inspection.status,'incomplete')
      await a(reset)
      assert.equal((await a('prepare()')).id,'gone')
      await a(fail)
      assert.equal((await a('confirmIntent()')).inspection.status,'incomplete')
      await a(reset)
      assert.equal(await a('deletes'),0)
      assert.deepEqual(await snap('broken-read'),before)
    })
    await t.test('040 055 cancelar, editor y borrador',async()=>{
      await a("begin('cancel')")
      const before=await snap('cancel')
      for(const effect of ['manager.cancel()','window.editor=true',"sessionStorage.setItem(productionKey,'?')",'model.dispose()']){
        assert.equal((await a('prepare()')).id,'gone')
        await a(effect)
        assert.equal((await a('confirmIntent()')).status,'blocked')
        await a('window.editor=false;sessionStorage.clear()')
      }
      assert.equal(await a('writes'),0)
      assert.deepEqual(await snap('cancel'),before)
    })
  })
  await session(dir,async tab=>{
    const a=await init(await tab(url))
    for(const [name,expected] of persisted){
      assert.deepEqual(await a("snapshot('"+name+"')"),expected)
      assert.equal(await a("normal('"+name+"')"),null)
    }
  })
})

test('F03-T08.C · 017 040 055 · sin respuesta, envío tardío y liberación',async t=>{
  const {createSession}=await import('../src/application/session.ts')
  const s=createSession(async()=>{throw {code:'INVALID_STATE',id:'x'}})
  await s.start()
  t.mock.timers.enable({apis:['setTimeout']})
  let check, reads=0, calls=0
  const port={
    diagnose:async()=>({id:'x',reason:'missing',entries:[]}),
    clearOrphan:(_,guard)=>{calls++;check=guard;return new Promise(()=>{})},
    inspect:async()=>{reads++;return {status:'incomplete',reason:'read'}},
  }
  const m=s.correction(port,()=> 'idle')
  const intent=await m.prepare()
  const pending=m.confirm(intent)
  m.cancel()
  assert.equal((await s.correction(port,()=> 'idle').prepare()).status,'blocked')
  t.mock.timers.tick(30000)
  assert.deepEqual(await pending,{status:'uncertain',code:'ER08-017',observed:{status:'incomplete',reason:'read'}})
  assert.throws(check)
  assert.equal((await m.confirm(intent)).status,'blocked')
  assert.equal((await m.prepare()).id,'x')
  assert.deepEqual([calls,reads],[1,1])
  await s.dispose()
})

test('F03-T08.C · 040 · cambios locales y guardado pendiente',async()=>{
  const {createSession}=await import('../src/application/session.ts')
  const saved=Promise.withResolvers()
  const s=createSession(async()=>({character:wololo,revision:7}),()=>saved.promise)
  await s.start()
  let reads=0
  const m=s.correction({diagnose:()=>{reads++}},()=> 'idle')
  s.dispatch({type:'SET_HEALTH',value:1})
  assert.equal(s.hasChanges(),true)
  assert.equal((await m.prepare()).status,'blocked')
  const flush=s.flush()
  assert.equal((await m.prepare()).status,'blocked')
  saved.resolve({character:s.snapshot().character,revision:8})
  await flush
  assert.equal(reads,0)
  await s.dispose()
})
