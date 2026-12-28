import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/application/session.ts'
import { character } from './helpers/creation-input.mjs'
import { origin, profile, session } from './helpers/chrome.mjs'

const date='2026-01-01T00:00:00Z'
const row=id=>({character:character(id),revision:1,createdAt:date,updatedAt:date,deletedAt:null,schemaVersion:1})
const edit=value=>({type:'SET_HEALTH',value})
const move=id=>({id,operation:'move',revision:1})
const rejected=(code='INVALID_STATE',id='A')=>({status:'rejected',error:{code,id}})
async function setup(id='A'){
  const db={active:'A',rows:{A:row('A'),B:row('B')},writes:0,saves:0,reads:0}
  const load=()=>structuredClone(db.rows[db.active]??null)
  const s=createSession(async()=>{
    db.reads++
    await db.read?.()
    return load()
  },async(c,revision)=>{
    db.saves++
    db.rows[c.id]={...db.rows[c.id],character:c,revision:revision+1}
    return load()
  })
  await s.start()
  const m=s.trash({
    async inspect(target){
      db.reads++
      const record=structuredClone(db.rows[target]??null)
      const active=db.active?{id:db.active,record:load()}:null
      await db.read?.()
      return {active,target:{record,state:!record?'missing':record.deletedAt?'trash':'available'}}
    },
    async commit(){
      db.writes++
      return db.commit()
    },
  },()=>'idle')
  const ready=await m.prepare(move(id))
  assert.equal(ready.status,'ready')
  return {s,m,db,intent:ready.intent}
}

test('INC-T06B-01 R01 · resume dentro de commit, selección nula y rechazo de A',async()=>{
  const {s,m,db,intent}=await setup()
  db.commit=async()=>{
    db.active=null
    await s.resume()
    return rejected()
  }
  assert.deepEqual(await m.confirm(intent),rejected())
  const before=s.snapshot()
  s.dispatch(edit(2))
  assert.deepEqual([before.status,s.snapshot().status,s.hasChanges()],['conflict','conflict',false])
  assert.equal(db.writes,1)
  assert.equal(db.saves,0)
})

const gate=()=>Promise.withResolvers()
function blocked(s){
  const before=s.snapshot()
  s.dispatch(edit(1))
  assert.equal(s.snapshot(),before)
  assert.equal(s.hasChanges(),false)
}

for(const [name,change,error] of [
  ['R02 origen inválido',db=>{db.active=null},rejected()],
  ['R03 conflicto de revisión',db=>{db.rows.A.revision++},rejected('REVISION_CONFLICT')],
  ['R04 activo eliminado',db=>{db.rows.A.deletedAt=date},rejected()],
  ['R05 contenido modificado',db=>{db.rows.A.character.money++},rejected()],
  ['R06 otra selección',db=>{db.active='B'},rejected()],
  ['R07 selección vacía',db=>{db.active=null},rejected('INVALID_STATE','B')],
  ['R10 sin resume',db=>{delete db.rows.A},rejected('NOT_FOUND')],
]){
  test(name+' · origen A y objetivo B',async()=>{
    const {db,s,m,intent}=await setup('B')
    db.commit=async()=>{
      change(db)
      if(!name.startsWith('R10')) await s.resume()
      blocked(s)
      return error
    }
    assert.deepEqual(await m.confirm(intent),error)
    assert.equal(s.snapshot().status,'conflict')
    blocked(s)
    assert.equal(db.saves,0)
    assert.equal(db.writes,1)
  })
}

for(const absent of [false,true]) test((absent?'R09 objetivo ausente':'R08 objetivo revisado')+' · R24 guardado y selección',async()=>{
  const {db,s,m,intent}=await setup('B')
  db.commit=async()=>{
    if(absent) delete db.rows.B
    else db.rows.B.revision++
    await s.resume()
    return rejected(absent?'NOT_FOUND':'REVISION_CONFLICT','B')
  }
  assert.equal((await m.confirm(intent)).status,'rejected')
  assert.equal(s.snapshot().status,'saved')
  s.dispatch(edit(4))
  await s.flush()
  assert.equal(db.saves,1)
  assert.equal(db.rows.A.character.resources.health.current,4)
  assert.ok(await s.select('C',async source=>{
    assert.equal(source.revision,2)
    return row('C')
  }))
  assert.equal(s.snapshot().character.id,'C')
})

test('R11 R17 R18 R20–23 · revalidación aplazada, nueva señal durante lectura y recuperación',async()=>{
  const {db,s,m,intent}=await setup()
  const old=s.forCurrentCharacter(), entered=gate(), done=gate()
  let reads=0
  db.commit=async()=>{
    await Promise.all([s.resume(),s.resume(),s.resume()])
    db.read=async()=>{
      if(++reads===1){entered.resolve();await done.promise}
    }
    return rejected()
  }
  const pending=m.confirm(intent)
  await entered.promise
  blocked(s)
  assert.equal(await s.select('B',assert.fail),false)
  assert.equal((await m.confirm(intent)).status,'blocked')
  await s.recover(true)
  assert.equal(reads,1)
  db.active='B'
  await s.resume()
  blocked(s)
  done.resolve()
  assert.equal((await pending).status,'rejected')
  assert.equal(reads,2)
  assert.equal(s.snapshot().status,'conflict')
  blocked(s)
  await s.recover()
  assert.equal(s.snapshot().character.id,'B')
  old(edit(2))
  assert.equal(s.hasChanges(),false)
  // Una edición legítima posterior se guarda una sola vez.
  s.dispatch(edit(3))
  await s.flush()
  assert.equal(db.rows.B.character.resources.health.current,3)
  assert.equal(db.saves,1)
  assert.equal(db.writes,1)
})

for(const cancel of [false,true]) test('R12 · resume en checking, cancelar '+cancel,async()=>{
  const {s,m,db,intent}=await setup()
  const entered=gate(), done=gate()
  db.read=async()=>{delete db.read;entered.resolve();await done.promise}
  const pending=m.confirm(intent)
  await entered.promise
  db.active=null
  await s.resume()
  if(cancel) assert.ok(m.cancel(intent))
  blocked(s)
  done.resolve()
  assert.equal((await pending).status,cancel?'blocked':'stale')
  assert.equal(s.snapshot().status,'conflict')
  blocked(s)
  assert.equal(db.writes,0)
})

test('R13 · aborto tras resume',async()=>{
  const {s,m,db,intent}=await setup()
  db.commit=async()=>{
    db.active=null
    await s.resume()
    return {status:'aborted',error:{code:'STORAGE_ERROR'}}
  }
  assert.equal((await m.confirm(intent)).status,'aborted')
  assert.equal(s.snapshot().status,'conflict')
  blocked(s)
})

for(const uncertain of [false,true]) test(uncertain?'R15 · retry incierto conserva la reserva':'R14 · confirmación y resume durante observe',async()=>{
  const {s,m,db,intent}=await setup('B')
  const entered=gate(), done=gate()
  db.commit=async()=>{
    await s.resume()
    const record=db.rows.B={...db.rows.B,revision:2,deletedAt:date}
    if(uncertain){
      db.read=()=>{throw Error('consulta')}
      return {status:'uncertain',cause:Error('respuesta')}
    }
    db.read=async()=>{delete db.read;entered.resolve();await done.promise}
    return {status:'confirmed',command:intent.command,selected:'A',record}
  }
  const pending=m.confirm(intent)
  if(uncertain){
    assert.equal((await pending).check,'unreadable')
    const before=db.reads
    await s.resume()
    await s.resume()
    assert.equal(db.reads,before)
    delete db.read
  }else await entered.promise
  db.active=null
  await s.resume()
  blocked(s)
  done.resolve()
  const result=await (uncertain?m.retryInspection(intent):pending)
  assert.equal(result.status,uncertain?'uncertain':'confirmed')
  assert.equal(result.check,'subsequent')
  assert.equal(s.snapshot().status,'empty')
  assert.equal(db.writes,1)
  assert.equal(db.saves,0)
})

test('R16 · error de lectura tras rechazo y recuperación explícita',async()=>{
  const {s,m,db,intent}=await setup()
  db.commit=async()=>{
    await s.resume()
    db.read=()=>{throw {code:'STORAGE_ERROR'}}
    return rejected()
  }
  assert.deepEqual(await m.confirm(intent),rejected())
  assert.equal(s.snapshot().status,'error')
  blocked(s)
  delete db.read
  await s.retry()
  assert.equal(s.snapshot().status,'saved')
  assert.equal((await m.confirm(intent)).status,'blocked')
  assert.equal(db.writes,1)
})

test('R19 · dispose durante la comprobación del origen',async()=>{
  const {s,m,db,intent}=await setup(), entered=gate(), done=gate()
  db.commit=async()=>{
    await s.resume()
    db.read=()=>{entered.resolve();return done.promise}
    return rejected()
  }
  const pending=m.confirm(intent)
  await entered.promise
  await s.dispose()
  db.active='B'
  done.resolve()
  await pending
  blocked(s)
  assert.equal(await s.select('B',assert.fail),false)
  assert.equal(db.writes,1)
})

test('R25 · Chrome, cambio de selección desde otra pestaña antes del commit de A',{timeout:90000},async t=>{
  const url=await origin(t)
  await session(profile(t),async tab=>{
    const a=await tab(url), b=await tab(url)
    for(const page of [a,b]) await page(`import('/src/infrastructure/local/character-repository.ts').then(api=>{
      window.api=api
      window.n='inc-t06b-01'
      window.repo=api.createIndexedDbCharacterRepository(n)
    })`)
    await a(`(async()=>{
      const {createSession}=await import('/src/application/session.ts')
      await api.loadSession(()=>(${JSON.stringify(character('A'))}),n)
      await repo.save(${JSON.stringify(character('B'))},null)
      window.s=createSession(()=>api.loadSession(undefined,n),(c,v)=>api.saveSession(c,v,n))
      await s.start()
      const port=api.localTrash(n)
      window.entered=Promise.withResolvers()
      window.done=Promise.withResolvers()
      const m=s.trash({...port,async commit(c){
        entered.resolve()
        await done.promise
        await s.resume()
        return port.commit(c)
      }},()=>'idle')
      const prepared=await m.prepare({id:'B',operation:'move',revision:1})
      window.pending=m.confirm(prepared.intent)
      await entered.promise
    })()`)
    await b('repo.setActiveCharacterId("B")')
    assert.deepEqual(await a(`done.resolve();pending.then(r=>{
      s.dispatch({type:'SET_HEALTH',value:1})
      return [r.status,r.error.code,s.snapshot().status,s.hasChanges()]
    })`),['rejected','INVALID_STATE','conflict',false])
    assert.equal(await b('repo.getActiveCharacterId()'),'B')
    assert.deepEqual(await b('repo.list().then(xs=>xs.map(x=>[x.character.id,x.revision]))'),[['A',1],['B',1]])
    assert.equal(await a('s.recover().then(()=>s.snapshot().character.id)'),'B')
  })
})
