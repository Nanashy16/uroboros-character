import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/application/session.ts'
import { wololo } from '../src/fixtures/wololo.ts'

const record = { character: wololo, revision: 3 }
const edit = value => ({type:'SET_HEALTH', value})
const ok = async (character, revision) => ({character, revision:revision+1})
const setup = save => createSession(async()=>record, save)
const tick = t => t.mock.timers.enable({apis:['setTimeout']})

test('Inicio concurrente, carga y acción sin efecto no escriben', async () => {
  let loads = 0
  const s = createSession(async()=>{loads++; return record}, assert.fail)
  assert.equal(s.snapshot().status,'loading')
  await Promise.all([s.start(),s.start()])
  s.dispatch(edit(35))
  await s.flush()
  assert.equal(loads,1)
  assert.equal(s.hasChanges(),false)
})
test('Sin selección no se edita',async()=>{
  const s = createSession(async()=>null,assert.fail)
  await s.start()
  s.dispatch(edit(1))
  assert.equal(s.snapshot().status,'empty')
})
test('Reintento tras error de lectura',async()=>{
  let first = true
  const s = createSession(async()=>{if(first) throw Error(); return record},ok)
  await s.start()
  assert.equal(s.snapshot().status,'error')
  first = false
  await s.retry()
  assert.equal(s.snapshot().status,'saved')
})
test('500 ms desde el último cambio',async t=>{
  tick(t)
  const s = setup(ok)
  await s.start()
  s.dispatch(edit(31))
  t.mock.timers.tick(400)
  s.dispatch(edit(32))
  t.mock.timers.tick(499)
  assert.equal(s.snapshot().status,'pending')
  t.mock.timers.tick(1)
  assert.equal(s.snapshot().status,'saving')
  await Promise.resolve()
  assert.equal(s.snapshot().status,'saved')
})
test('2 segundos con edición continua',async t=>{
  tick(t)
  const s = setup(ok)
  await s.start()
  for(let i=1;i<=5;i++){
    s.dispatch(edit(i))
    t.mock.timers.tick(400)
  }
  assert.equal(s.snapshot().status,'saving')
})
test('Vaciado inmediato, una escritura en vuelo y revisión encadenada',async()=>{
  const calls = []
  const wait = Promise.withResolvers()
  const s = setup(async(c,r)=>{
    calls.push([c.resources.health.current,r])
    await wait.promise
    return ok(c,r)
  })
  await s.start()
  s.dispatch(edit(30))
  const saving = s.flush()
  s.dispatch(edit(29))
  s.dispatch(edit(28))
  await s.flush()
  assert.deepEqual(calls,[[30,3]])
  wait.resolve()
  await saving
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(calls,[[30,3],[28,4]])
  assert.equal(s.hasChanges(),false)
  assert.equal(wololo.resources.health.current,35)
})
for(const code of ['INVALID_STATE','NOT_FOUND','REVISION_CONFLICT','STORAGE_ERROR']){
  test(code+' conserva la edición más reciente y controla reintentos',async()=>{
    let calls = 0
    const s = setup(async(c,r)=>{if(++calls===1) throw {code}; return ok(c,r)})
    await s.start()
    s.dispatch(edit(25))
    const pending = s.flush()
    s.dispatch(edit(20))
    await pending
    s.dispatch(edit(12))
    await s.flush()
    assert.equal(s.snapshot().character.resources.health.current,20)
    assert.equal(calls,1)
    assert.equal(s.hasChanges(),true)
    await s.retry()
    assert.equal(s.snapshot().status,code==='STORAGE_ERROR'?'saved':'conflict')
    assert.equal(calls,code==='STORAGE_ERROR'?2:1)
  })
}

test('Equivalencia profunda y reversión sin escritura',async t=>{
  tick(t)
  let calls=0
  const s=setup(async(c,r)=>{calls++;return ok(c,r)})
  await s.start()
  s.dispatch({type:'CHANGE_ITEM_QUANTITY',id:wololo.inventory[0].id,amount:0})
  s.dispatch(edit(20))
  s.dispatch(edit(35))
  t.mock.timers.tick(2500)
  assert.equal(calls,0)
  assert.equal(s.snapshot().status,'saved')
})

test('Reversión durante escritura y reanudación serializada',async()=>{
  const wait=Promise.withResolvers()
  let stored=record, reads=0
  const s=createSession(async()=>{reads++;return stored},async(c,r)=>{
    await wait.promise
    stored=await ok(c,r)
    return stored
  })
  await s.start()
  s.dispatch(edit(12))
  const pending=s.flush()
  s.dispatch(edit(35))
  await s.flush()
  s.resume()
  s.resume()
  assert.equal(reads,1)
  wait.resolve()
  await pending
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(reads,2)
  assert.equal(stored.revision,5)
  assert.equal(stored.character.resources.health.current,35)
})

test('Revisión externa limpia, edición durante lectura, cancelar y confirmar',async()=>{
  let stored=record
  const s=createSession(async()=>stored,assert.fail)
  await s.start()
  stored={...record,revision:4,character:{...wololo,money:44}}
  await s.resume()
  assert.equal(s.snapshot().character.money,44)
  stored={...record,revision:5}
  const check=s.resume()
  s.dispatch(edit(14))
  await check
  assert.equal(s.snapshot().code,'REVISION_CONFLICT')
  await s.reload(false)
  assert.equal(s.snapshot().character.resources.health.current,14)
  await s.reload(true)
  assert.equal(s.snapshot().character,wololo)
  assert.equal(s.hasChanges(),false)
})

test('A-B-A con desmontaje y respuesta tardía de la primera A',async()=>{
  const wait=Promise.withResolvers()
  const a=createSession(()=>wait.promise,ok)
  const pending=a.start()
  a.dispose()
  const b=createSession(async()=>({...record,character:{...wololo,id:'B'}}),ok)
  await b.start()
  assert.equal(b.snapshot().character.id,'B')
  b.dispose()
  const next=setup(ok)
  await next.start()
  assert.notEqual(a.id,next.id)
  next.dispatch(edit(22))
  await next.flush()
  wait.resolve(record)
  await pending
  assert.equal(a.snapshot().character,undefined)
  assert.equal(next.snapshot().character.resources.health.current,22)
})

test('Reintentos repetidos solo para fallos de almacenamiento',async()=>{
  for(const code of ['INVALID_DATA','DUPLICATE_ID','STORAGE_ERROR']){
    let calls=0
    const s=setup(async()=>{calls++;throw {code}})
    await s.start()
    s.dispatch(edit(21))
    await s.flush()
    await s.retry()
    await s.retry()
    assert.equal(calls,code==='STORAGE_ERROR'?3:1)
    assert.equal(s.snapshot().code,code)
    assert.equal(s.snapshot().character.resources.health.current,21)
  }
})
