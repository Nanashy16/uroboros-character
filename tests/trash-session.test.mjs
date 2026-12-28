import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/application/session.ts'
import { beginCreation, compatible } from '../src/application/creation/coordinator.ts'
import { startAttempt } from '../src/application/creation/temporary.ts'
import { character, draft } from './helpers/creation-input.mjs'
import { origin, profile, session } from './helpers/chrome.mjs'

const date='2026-01-01T00:00:00Z'
const record=(id,trashed=false)=>({character:character(id),revision:1,createdAt:date,updatedAt:date,
  schemaVersion:1,deletedAt:trashed?date:null})
const edit=value=>({type:'SET_HEALTH',value})
const hp=s=>s.snapshot().character?.resources.health.current
const gate=()=>Promise.withResolvers()
const request=(id='A',operation='move')=>({id,operation,revision:1})
const idle=()=>'idle'

// Doble del puerto, con barreras independientes para ordenar guardado, commit y lecturas.
async function setup({active='A',trashed=false}={}) {
  const db={active,rows:{A:record('A'),B:record('B',trashed),C:record('C')},
    saves:[],writes:[],reads:0,guard:'idle'}
  const s=createSession(async()=>{
    await db.load?.()
    return structuredClone(db.rows[db.active]??null)
  },async(c,revision)=>{
    db.saves.push(revision)
    await db.save?.()
    db.rows.A={...db.rows.A,character:c,revision:revision+1}
    return structuredClone(db.rows.A)
  })
  const port={
    async inspect(id){
      db.reads++
      await db.read?.()
      const row=db.rows[id]
      const target=db.target??{state:!row?'retired':row.deletedAt?'trash':'available',record:row??null}
      return structuredClone({target,active:db.active?{id:db.active,record:db.rows[db.active]??null}:null})
    },
    async commit(command){
      db.writes.push(command)
      await db.wait?.()
      if(db.reject) return {status:db.reject,error:{code:'STORAGE_ERROR'}}
      if(db.lost==='before') throw Error('sin respuesta')
      const {id,operation}=command
      const now='2026-02-01T00:00:00Z'
      if(operation==='delete') delete db.rows[id]
      else db.rows[id]={...db.rows[id],revision:command.revision+1,updatedAt:now,deletedAt:operation==='move'?now:null}
      if(id===db.active) db.active=null
      const result={status:'confirmed',command,selected:db.active,record:structuredClone(db.rows[id]??null)}
      db.after?.()
      if(db.lost==='after') return {status:'uncertain',cause:Error('perdida')}
      return result
    },
  }
  await s.start()
  const manage=()=>s.trash(port,()=>db.guard)
  return {s,db,port,manage,m:manage()}
}
async function ready(m,q=request()){
  const prepared=await m.prepare(q)
  assert.equal(prepared.status,'ready')
  return prepared.intent
}

test('B01 B03 B05–10 B12 B14 B30–32 B34 · intención literal, reserva única y cancelación',async()=>{
  const {s,m,db,manage}=await setup()
  const input=request(), start=m.prepare(input)
  Object.assign(input,{id:'C',operation:'delete',revision:10})
  assert.equal((await manage().prepare(request())).status,'blocked')
  s.dispatch(edit(4))
  assert.equal(hp(s),9)
  assert.equal(await s.select('C',assert.fail),false)
  assert.equal(s.captureCreation('X',{}),undefined)
  await s.recover(true)
  const {intent}=await start
  assert.deepEqual(intent.command,{...request(),active:{id:'A',revision:1}})
  assert.throws(()=>{intent.record.character.id='C'})
  assert.throws(()=>{intent.command.active.revision++})
  assert.equal((await m.confirm({...intent})).status,'blocked')
  const other=await setup()
  const theirs=await ready(other.m)
  assert.equal((await other.m.confirm(intent)).status,'blocked')
  other.m.cancel(theirs)
  assert.ok(m.cancel(intent))
  assert.equal((await m.confirm(intent)).status,'blocked')
  assert.equal(db.writes.length+db.saves.length,0)
  s.dispatch(edit(4))
  await s.flush()
  assert.equal(hp(s),4)
})

for(const [id,op,active,label] of [
  ['A','move','A','B16 B24 B37–40 B54'],['B','move','A','B04 B17 B43–44'],
  ['B','restore','A','B18 B45 B47'],['B','delete','A','B19 B48'],
  ['B','restore',null,'B02 B46 B47'],['B','delete',null,'B02 B49'],
]) test(label+' · '+op+' '+id+' desde '+active,async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {s,m,db}=await setup({active,trashed:op!=='move'})
  const old=s.forCurrentCharacter()
  old(edit(6))
  const intent=await ready(m,request(id,op))
  assert.equal(intent.command.revision,id==='A'?2:1)
  if(active) assert.equal(intent.command.active.revision,2)
  assert.deepEqual(db.saves,active?[1]:[])
  const before=s.snapshot().character
  assert.deepEqual(await m.confirm(intent),{status:'confirmed',check:'compatible',retryable:false})
  assert.equal(db.writes.length,1)
  assert.equal(s.snapshot().character,id==='A'?undefined:before)
  assert.equal(s.snapshot().status,active && id!=='A'?'saved':'empty')
  old(edit(3))
  t.mock.timers.tick(2500)
  await s.flush()
  assert.equal(db.saves.length,active?(id==='A'?1:2):0)
  if(active && id!=='A') assert.equal(hp(s),3)
  if(op==='delete') assert.equal(db.rows.B,undefined)
})

for(const later of [false,true]) test('B20–24 B78–79 B83–84 · guardado en vuelo, edición posterior '+later,async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {s,m,db}=await setup(), wait=gate()
  db.save=()=>wait.promise
  s.dispatch(edit(7))
  const first=s.flush()
  if(later) s.dispatch(edit(6))
  const prepared=ready(m)
  await s.resume()
  await s.flush()
  t.mock.timers.tick(3000)
  assert.equal(db.reads+db.writes.length,0)
  wait.resolve()
  await first
  const intent=await prepared
  assert.equal(intent.record.revision,later?3:2)
  assert.equal(intent.record.character.resources.health.current,later?6:7)
  assert.ok(m.cancel(intent))
  t.mock.timers.tick(5000)
  assert.deepEqual(db.saves,later?[1,2]:[1])
  assert.equal(db.writes.length,0)
})

for(const code of ['STORAGE_ERROR','REVISION_CONFLICT','INVALID_STATE','NOT_FOUND'])
  test('B26–29 · fallo de guardado '+code,async()=>{
    const {s,m,db}=await setup()
    db.save=()=>{throw {code}}
    s.dispatch(edit(2))
    assert.equal((await m.prepare(request('B'))).status,'drain')
    assert.ok(s.hasChanges())
    assert.equal(hp(s),2)
    assert.equal(s.snapshot().code,code)
    delete db.save
    await s.retry()
    assert.equal(s.hasChanges(),code!=='STORAGE_ERROR')
    assert.equal(db.writes.length+db.reads,0)
  })

for(const reject of ['rejected','aborted']) test('B35–36 B52–53 · '+reject,async()=>{
  const {s,m,db}=await setup()
  db.reject=reject
  const result=await m.confirm(await ready(m))
  assert.equal(result.status,reject)
  assert.equal(result.error.code,'STORAGE_ERROR')
  assert.ok(m.cancel(await ready(m)))
  assert.equal(hp(s),9)
})

for(const change of ['selection','source','target','removed','restored','read'])
  test('B15 B25 B68–72 · cambio durante confirmación '+change,async()=>{
    const {db,m}=await setup({trashed:change==='restored'})
    const intent=await ready(m,request('B',change==='restored'?'delete':'move'))
    if(change==='selection') db.active='C'
    if(change==='source') db.rows.A.revision++
    if(change==='target') db.rows.B.revision++
    if(change==='removed') delete db.rows.A
    if(change==='restored') db.rows.B.deletedAt=null
    if(change==='read') db.read=()=>{throw Error()}
    assert.equal((await m.confirm(intent)).status,change==='read'?'unreadable':'stale')
    assert.equal(db.writes.length,0)
    assert.equal((await m.confirm(intent)).status,'blocked')
  })

test('B11 B13 B39 B75 B95 · consumo único e invalidación de generación',async()=>{
  const {s,m,db}=await setup()
  const intent=await ready(m), old=s.forCurrentCharacter(), choose=s.selector(assert.fail)
  const result=m.confirm(intent)
  assert.equal((await m.confirm(intent)).status,'blocked')
  assert.equal((await result).status,'confirmed')
  assert.equal((await m.prepare(request('B'))).status,'blocked')
  assert.equal(await choose('C'),false)
  assert.ok(await s.select('C',async()=>db.rows.C))
  old(edit(1))
  assert.equal(hp(s),9)
  assert.equal(db.writes.length,1)
})

for(const [id,op,lost] of [['A','move','before'],['A','move','after'],['B','move','after'],
  ['B','restore','after'],['B','delete','after']])
  test('B55–59 B62 B94 · respuesta perdida '+[id,op,lost].join(' '),async()=>{
    const {m,db,s}=await setup({trashed:op!=='move'})
    db.lost=lost
    const intent=await ready(m,request(id,op))
    const result=await m.confirm(intent)
    assert.equal(result.status,'uncertain')
    assert.equal(result.check,lost==='before'?'unchanged':'compatible')
    assert.equal(s.snapshot().character?.id,db.active??undefined)
    assert.equal((await m.confirm(intent)).status,'blocked')
    if(lost==='before') assert.ok(m.cancel(await ready(m)))
    assert.equal(db.writes.length,1)
  })

for(const kind of ['missing','collision','invalid-mark','unreadable','confirmed'])
  test('B60–66 B90 · comprobación recuperable '+kind,async()=>{
    const {m,db,s,manage}=await setup()
    if(kind!=='confirmed') db.lost='after'
    db.after=()=>{
      if(['confirmed','unreadable'].includes(kind)) db.read=()=>{throw Error('lectura')}
      else db.target={state:kind,record:null}
    }
    const intent=await ready(m)
    const result=await m.confirm(intent)
    assert.equal(result.status,kind==='confirmed'?'confirmed':'uncertain')
    assert.equal(result.check,db.read?'unreadable':kind==='missing'?'missing':'inconsistent')
    assert.ok(result.retryable)
    if(kind==='confirmed') assert.equal(s.snapshot().status,'empty')
    assert.equal((await m.retryInspection(intent)).check,result.check)
    assert.equal((await manage().prepare(request('C'))).status,'blocked')
    s.dispatch(edit(1))
    await s.recover(true)
    assert.equal(await s.select('C',assert.fail),false)
    delete db.read
    delete db.target
    const retry=m.retryInspection(intent)
    assert.equal((await m.retryInspection(intent)).status,'blocked')
    assert.equal((await retry).check,'compatible')
    assert.equal(s.snapshot().status,'empty')
    assert.equal(db.writes.length,1)
    assert.equal(db.saves.length,0)
  })

for(const lost of [false,true]) test('B67 B73 · cambio posterior de selección, incierto '+lost,async()=>{
  const {m,s,db}=await setup()
  db.lost=lost?'after':null
  db.after=()=>{db.active='C'}
  const result=await m.confirm(await ready(m))
  assert.equal(result.check,'subsequent')
  assert.equal(s.snapshot().character.id,'C')
  assert.equal(db.writes.length,1)
})

test('B74 B80 · cancelar durante consulta y resolver en orden inverso',async()=>{
  const {s,m,db}=await setup(), delayed=gate()
  const first=await ready(m,request('B'))
  db.read=()=>delayed.promise
  const pending=m.confirm(first)
  assert.ok(m.cancel(first))
  delete db.read
  assert.equal((await m.confirm(await ready(m))).status,'confirmed')
  delayed.resolve()
  assert.equal((await pending).status,'blocked')
  assert.equal(s.snapshot().status,'empty')
  assert.equal(db.writes.length,1)
})

for(const stage of ['save','ready','commit','inspect'])
  test('B76–84 · cierre durante '+stage,async()=>{
    const {s,m,db}=await setup(), entered=gate(), done=gate()
    const wait=()=>{entered.resolve();return done.promise}
    if(stage==='save'){db.save=wait;s.dispatch(edit(2))}
    if(stage==='commit') db.wait=wait
    if(stage==='inspect') db.after=()=>{db.read=wait}
    const pending=stage==='save'?m.prepare(request()):null
    const intent=pending?undefined:await ready(m)
    const result=intent && stage!=='ready'?m.confirm(intent):null
    if(stage!=='ready') await entered.promise
    if(result) assert.equal(m.cancel(intent),false)
    await s.resume()
    await s.flush()
    await s.dispose()
    done.resolve()
    if(pending) assert.equal((await pending).status,'drain')
    if(result) assert.equal((await result).check,'closed')
    if(intent) assert.equal((await m.confirm(intent)).status,'blocked')
    await s.start()
    await s.flush()
    assert.equal(db.writes.length,result?1:0)
    assert.equal(db.saves.length,pending?1:0)
  })

test('B33 B88 · exclusión durante alta real y bloqueo por contexto del asistente',async()=>{
  const {s,m,db}=await setup()
  const started=gate(), finish=gate()
  const confirm=s.creator('D',{async commit(){
    started.resolve()
    await finish.promise
    return {code:'STORAGE_ERROR'}
  }})
  const creating=confirm(draft())
  await started.promise
  assert.equal((await m.prepare(request())).status,'blocked')
  finish.resolve()
  assert.equal((await creating).status,'aborted')
  for(const kind of ['open','uncertain','unknown']){
    db.guard=kind
    assert.equal((await m.prepare(request())).status,'blocked')
    db.guard='idle'
    const intent=await ready(m)
    db.guard=kind
    assert.equal((await m.confirm(intent)).status,'blocked')
  }
  assert.equal(db.writes.length,0)
})

for(const memory of [true,false]) test('B85–92 · borrador y recuperación sin reescritura, memoria '+memory,async()=>{
  const {s,m,db,manage}=await setup()
  let raw=null, reads=0, retired=false
  const access=()=>{
    if(memory) throw Error('sessionStorage')
    return {getItem:()=>raw,setItem:(_,v)=>{raw=v},removeItem:assert.fail}
  }
  const creation=beginCreation(s,{commit:assert.fail,async inspect(id){
    reads++
    return {active:db.active,record:retired?null:record(id,true),retired}
  }},access)
  const a={...startAttempt('transcription',creation.origin,creation.id),draft:draft(),uncertain:true}
  const original=JSON.stringify(a)
  assert.equal(creation.storage.save(a),!memory)
  const bytes=raw
  await m.confirm(await ready(m,request('B')))
  assert.equal(raw,bytes)
  await m.confirm(await ready(m))
  assert.equal(s.snapshot().status,'empty')
  const next=manage()
  await next.confirm(await ready(next,{id:'A',operation:'restore',revision:2}))
  await s.select('A',async()=>db.rows.A)
  const current=s.captureCreation('X',{})
  assert.equal(current.origin.revision,3)
  assert.equal(compatible(a.origin,current.origin),false)
  assert.equal(await creation.inspect(a),'conflict')
  retired=true
  assert.equal(await creation.inspect(a),'retired')
  assert.equal(await creation.reviewAgain(a),undefined)
  assert.equal((await creation.submit(a,true)).status,'blocked')
  assert.equal(reads,3)
  assert.equal(raw,bytes)
  assert.equal(JSON.stringify(a),original)
  assert.equal(db.writes.length,3)
})

test('B05 B13 B25 · lectura previa de resume no adopta una intención vieja',async()=>{
  const {s,m,db}=await setup(), waiting=gate()
  db.load=()=>waiting.promise
  db.rows.A.revision++
  const reading=s.resume()
  assert.equal((await m.prepare(request())).status,'blocked')
  waiting.resolve()
  await reading
  assert.equal((await m.prepare(request())).status,'blocked')
  assert.equal(db.writes.length,0)
})

test('B07 B15 B25 B34 · error de lectura inicial, revisión obsoleta y cancelación tras guardar',async()=>{
  const {s,m,db}=await setup()
  db.read=()=>{throw Error('lectura')}
  assert.equal((await m.prepare(request())).status,'unreadable')
  delete db.read
  s.dispatch(edit(5))
  assert.ok(m.cancel(await ready(m)))
  assert.equal((await m.prepare(request())).status,'stale')
  db.rows.B.revision++
  assert.equal((await m.prepare(request('B'))).status,'stale')
  assert.equal(db.rows.A.character.resources.health.current,5)
  assert.equal(db.writes.length,0)
  assert.deepEqual(db.saves,[1])
})

// Se ejecuta en cada pestaña, sin React ni acceso al perfil del propietario.
async function install(input){
  const api=await import('/src/infrastructure/local/character-repository.ts')
  const {createSession}=await import('/src/application/session.ts')
  const n='trash-session-test'
  const repo=api.createIndexedDbCharacterRepository(n)
  const port=api.localTrash(n)
  const open=async()=>{
    const s=createSession(()=>api.loadSession(undefined,n),(c,v)=>api.saveSession(c,v,n))
    await s.start()
    return s
  }
  const prepare=async(s,id,operation,revision)=>{
    const m=s.trash(port,()=>'idle')
    const result=await m.prepare({id,operation,revision})
    if(result.status!=='ready')throw Error('preparación '+result.status)
    return ()=>m.confirm(result.intent)
  }
  const mark=()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open(n)
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const get=db.transaction('settings').objectStore('settings').get('firstInstall')
      get.onsuccess=()=>{db.close();resolve(get.result)}
      get.onerror=()=>reject(get.error)
    }
  })
  Object.assign(window,{openSession:open,api,input,n,repo,port,prepare,mark})
}

test('B41–42 B49–51 B81–82 B93 B95–100 · Chrome y dos pestañas',{timeout:90000},async t=>{
  const url=await origin(t)
  await session(profile(t),async tab=>{
    const a=await tab(url), b=await tab(url)
    for(const page of [a,b]) await page('('+install+')('+JSON.stringify(character('A'))+')')
    await a('api.loadSession(()=>input,n)')
    for(const page of [a,b]) await page('openSession().then(x=>{window.s=x})')
    assert.equal(await a('mark()'),'done')
    await b('openSession().then(x=>{window.prior=x})')
    await a('s.dispatch({type:"SET_HEALTH",value:5})')
    assert.equal((await a('prepare(s,"A","move",1).then(run=>run())')).status,'confirmed')
    assert.equal(await a('s.snapshot().status'),'empty')
    assert.equal(await b('repo.list().then(x=>x.length)'),0)
    assert.equal(await b('openSession().then(x=>x.snapshot().status)'),'empty')
    assert.equal(await b('mark()'),'done')
    const stale='s.dispatch({type:"SET_HEALTH",value:2});s.flush().then(()=>s.snapshot().status)'
    assert.equal(await b(stale),'conflict')
    assert.equal(await a('repo.list().then(x=>x.length)'),0)
    assert.equal((await a('prepare(s,"A","restore",3).then(run=>run())')).status,'confirmed')
    assert.equal(await a('s.select("A",(old,id)=>api.selectSession(old,id,n))'),true)
    assert.equal(await b('prior.dispatch({type:"SET_HEALTH",value:3});prior.flush().then(()=>prior.snapshot().status)'),'conflict')
    assert.deepEqual(await a('repo.getById("A").then(x=>[x.revision,x.character.resources.health.current])'),[4,5])
    await b('openSession().then(x=>{window.s=x})')
    await a('prepare(s,"A","move",4).then(run=>{window.send=run})')
    await b('repo.save({...input,id:"E"},null).then(()=>repo.setActiveCharacterId("E")).then(()=>repo.setActiveCharacterId("A"))')
    assert.equal((await a('send()')).status,'confirmed')
    assert.equal((await a('prepare(s,"A","delete",5).then(run=>run())')).status,'confirmed')
    assert.equal(await b(stale),'conflict')
    assert.equal(await b('port.inspect("A").then(x=>x.target.state)'),'retired')
    assert.equal(await a('repo.getById("A")'),null)
    assert.equal(await a('mark()'),'done')
    await a('Promise.all(["B","C","D"].map(id=>repo.save({...input,id},null)))')
    for(const page of [a,b]) await page('openSession().then(x=>{window.s=x})')
    for(const ids of [['B','C'],['D','D']]){
      await Promise.all([a,b].map((page,i)=>page('prepare(s,"'+ids[i]+'","move",1).then(run=>{window.send=run})')))
      const results=await Promise.all([a('send()'),b('send()')])
      assert.equal(results.filter(x=>x.status==='confirmed').length,ids[0]==='D'?1:2)
      if(ids[0]==='D') assert.ok(results.some(x=>['stale','rejected'].includes(x.status)))
    }
    assert.deepEqual(await a('repo.list("trash").then(xs=>xs.map(x=>[x.character.id,x.revision]))'),
      [['B',2],['C',2],['D',2]])
    assert.equal(await b('repo.getActiveCharacterId()'),null)
    assert.equal(await b('mark()'),'done')
  })
})

for(const change of ['none','target','active','read']) test('B68–70 B78 · reanudar '+change,async()=>{
  const {m,s,db}=await setup()
  const intent=await ready(m,request('B'))
  if(change==='active') db.rows.A.revision++
  if(change==='target') db.rows.B.revision++
  if(change==='read') db.read=()=>{throw Error()}
  await s.resume()
  assert.equal(db.reads,2)
  assert.equal(db.writes.length,0)
  assert.equal((await m.confirm(intent)).status,change==='none'?'confirmed':'blocked')
  assert.equal(db.writes.length,change==='none'?1:0)
  if(change==='active'){
    assert.equal(s.snapshot().status,'conflict')
    await s.recover()
    assert.equal(s.snapshot().status,'saved')
  }
})

for(const conflict of [true,false]) test('B17 B20 B27 B28 B84 · cola de A antes de B, conflicto '+conflict,async()=>{
  const {s,m,db}=await setup(), waiting=gate()
  db.save=async()=>{
    await waiting.promise
    if(conflict) throw {code:'REVISION_CONFLICT'}
  }
  s.dispatch(edit(4))
  const saving=s.flush()
  const pending=m.prepare(request('B'))
  await Promise.resolve()
  assert.equal(db.reads+db.writes.length,0)
  waiting.resolve()
  await saving
  const result=await pending
  assert.equal(hp(s),4)
  if(conflict){
    assert.equal(result.status,'drain')
    assert.equal(s.snapshot().status,'conflict')
    assert.equal(db.writes.length,0)
  } else {
    assert.equal(result.intent.command.active.revision,2)
    assert.equal((await m.confirm(result.intent)).status,'confirmed')
  }
})

for(const lost of [true,false]) test('B67 B72 · restauración externa después del envío, incierto '+lost,async()=>{
  const {s,m,db}=await setup()
  if(lost) db.lost='after'
  db.after=()=>{db.rows.A={...db.rows.A,revision:3,deletedAt:null}}
  const result=await m.confirm(await ready(m))
  assert.equal(result.status,lost?'uncertain':'confirmed')
  assert.equal(result.check,'subsequent')
  assert.equal(s.snapshot().status,'empty')
  assert.equal(db.rows.A.revision,3)
  assert.equal(db.writes.length,1)
})

test('B60–67 · misma revisión con contenido diferente mantiene el bloqueo',async()=>{
  const {m,db,s}=await setup()
  db.after=()=>{db.rows.A.character.money++}
  const intent=await ready(m)
  const result=await m.confirm(intent)
  assert.equal(result.status,'confirmed')
  assert.equal(result.check,'inconsistent')
  assert.equal(s.snapshot().status,'empty')
  db.rows.A.character.money--
  assert.equal((await m.retryInspection(intent)).check,'compatible')
  assert.equal(db.writes.length,1)
})
