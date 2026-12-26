import test from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/application/session.ts'
import { createAndSelectSession } from '../src/infrastructure/local/character-repository.ts'
import { draft, character } from './helpers/creation-input.mjs'

const date = '2026-01-01T00:00:00Z'
const record = (character, revision=1) => ({
  character, revision, createdAt:date, updatedAt:date, deletedAt:null, schemaVersion:1,
})
const hp = c => c.resources.health.current
const edit = value => ({type:'SET_HEALTH',value})
const original = () => record(character('A',30))

test('Entrada P-B11/12/18 · rechazo antes de abrir IndexedDB',async()=>{
  for (const value of [{},draft(),character(' '),{...character('B'),money:Infinity}])
    await assert.rejects(createAndSelectSession({kind:'empty'},value),{code:'INVALID_DATA'})
  const s=createSession(async()=>null,assert.fail)
  await s.start()
  assert.equal((await s.creator('B',{commit:assert.fail})({})).status,'invalid')
})

for (const mode of ['éxito','segunda falla','conflicto','aborto','otra selección']) {
  test('Cola 30-25-20 · '+mode,async()=>{
    const gates=[Promise.withResolvers(),Promise.withResolvers()]
    const second=Promise.withResolvers()
    let a=original(), b, calls=0, commits=0
    const s=createSession(async()=>a,async(c,revision)=>{
      const index=calls++
      if(index===1)second.resolve()
      await gates[index].promise
      if(index===1 && mode==='segunda falla')throw {code:'STORAGE_ERROR'}
      if(index===1 && mode==='conflicto')throw {code:'REVISION_CONFLICT'}
      a=record(c,revision+1)
      return a
    })
    await s.start()
    const old=s.forCurrentCharacter()
    const confirm=s.creator('B',{async commit(source,c){
      commits++
      assert.deepEqual(source,{kind:'selected',id:'A',revision:3})
      assert.equal(hp(a.character),20)
      if(mode==='aborto')return {code:'STORAGE_ERROR'}
      if(mode==='otra selección')return {code:'INVALID_STATE',id:'A'}
      b=record(c)
      return b
    }})
    old(edit(25))
    const first=s.flush()
    old(edit(22))
    old(edit(20))
    const d=draft()
    const pending=confirm(d)
    d.resources.health.current=3
    old(edit(1))
    assert.equal((await confirm(d)).status,'blocked')
    assert.equal(await s.select('C',assert.fail),false)
    assert.equal(commits,0)
    gates[0].resolve()
    await first
    await second.promise
    assert.equal(hp(a.character),25)
    assert.equal(a.revision,2)
    assert.equal(commits,0)
    assert.equal(s.hasChanges(),true)
    gates[1].resolve()
    const result=await pending
    assert.equal(calls,2)
    if(mode==='segunda falla'||mode==='conflicto'){
      assert.equal(result.status,'drain')
      assert.equal(commits,0)
      assert.equal(s.hasChanges(),true)
      assert.equal(hp(s.snapshot().character),20)
      assert.equal(s.snapshot().status,mode==='conflicto'?'conflict':'error')
      assert.equal((await confirm(d)).status,'blocked')
      return
    }
    assert.equal(commits,1)
    assert.equal(a.revision,3)
    assert.equal(hp(a.character),20)
    if(mode!=='éxito'){
      assert.equal(result.status,'aborted')
      assert.equal(b,undefined)
      assert.equal(s.snapshot().character.id,'A')
      assert.equal(s.snapshot().status,mode==='aborto'?'saved':'conflict')
      return
    }
    assert.equal(result.status,'created')
    assert.equal(b.revision,1)
    assert.equal(hp(b.character),9)
    old(edit(2))
    assert.equal(hp(s.snapshot().character),9)
    await s.flush()
    assert.equal(calls,2)
    await s.select('A',async source=>{
      assert.equal(source.revision,1)
      return a
    })
    old(edit(5))
    assert.equal(hp(s.snapshot().character),20)
    assert.equal((await confirm(d)).status,'blocked')
  })
}

test('Reversión y reintento · sin escrituras redundantes',async()=>{
  let a=original(), attempts=0
  const s=createSession(async()=>a,async(c,v)=>{
    assert.equal(c.id,'B')
    assert.equal(v,1)
    return a=record(c,v+1)
  })
  await s.start()
  s.dispatch(edit(21))
  s.dispatch(edit(30))
  const confirm=s.creator('B',{async commit(source,c){
    assert.equal(source.revision,1)
    assert.equal(c.id,'B')
    if(!attempts++)return {code:'STORAGE_ERROR'}
    return record(c)
  }})
  assert.equal((await confirm(draft())).status,'aborted')
  s.retry()
  assert.equal(attempts,1)
  assert.equal((await confirm(draft())).status,'created')
  assert.equal((await confirm(draft())).status,'blocked')
  assert.equal(attempts,2)
  await s.flush()
  assert.equal(a.character.id,'A')
  s.dispatch(edit(8))
  await s.flush()
  assert.equal(a.revision,2)
  assert.equal(hp(a.character),8)
})

for (const mode of ['igual','ajeno','revisión','papelera','selección','ilegible','respuesta inválida']) {
  test('Incierto · '+mode,async()=>{
    let calls=0, reads=0, active='B'
    const s=createSession(async()=>original(),assert.fail)
    await s.start()
    const confirm=s.creator('B',{
      async commit(){
        calls++
        if(mode==='respuesta inválida')return original()
        throw Error('sin respuesta')
      },
      async inspect(id){
        reads++
        assert.equal(id,'B')
        const r=record(character('B'))
        if(mode==='ajeno')r.character.money++
        if(mode==='revisión')r.revision++
        if(mode==='papelera')r.deletedAt=date
        if(mode==='selección')active='C'
        if(mode==='ilegible')throw Error()
        return {active,record:r}
      },
    })
    const result=await confirm(draft())
    assert.equal(result.status,'uncertain')
    assert.equal(result.matchingSelection,mode==='ilegible'?null:['igual','respuesta inválida'].includes(mode))
    assert.equal(s.snapshot().character.id,'A')
    assert.equal(s.snapshot().status,'conflict')
    assert.equal((await confirm(draft())).status,'blocked')
    await s.recover()
    assert.equal((await confirm(draft())).status,'blocked')
    assert.equal(calls,1)
    assert.equal(reads,1)
  })
}

for(const close of [true,false])test('Respuesta tardía · '+(close?'desmontaje':'reanudación'),async()=>{
  const gate=Promise.withResolvers(), entered=Promise.withResolvers()
  let reads=0
  const s=createSession(async()=>++reads===1?'new':record(character('B')),assert.fail)
  await s.start()
  const pending=s.creator('B',{async commit(source,c){
    assert.equal(source.kind,'first')
    entered.resolve()
    await gate.promise
    return record(c)
  }})(draft())
  await entered.promise
  s.accept()
  s.resume()
  assert.equal(reads,1)
  if(close)await s.dispose()
  gate.resolve()
  assert.equal((await pending).status,close?'closed':'created')
  assert.equal(s.snapshot().character?.id,close?undefined:'B')
  assert.equal(reads,close?1:2)
})

test('Lectura externa · revisión nueva invalida el intento anterior',async()=>{
  let a=original()
  const s=createSession(async()=>a,assert.fail)
  await s.start()
  const confirm=s.creator('B',{commit:assert.fail})
  a=record(character('A',22),2)
  await s.resume()
  assert.equal((await confirm(draft())).status,'blocked')
  assert.equal(hp(s.snapshot().character),22)
})

test('Pendiente · se guarda una sola vez antes de crear',async()=>{
  let writes=0
  const s=createSession(async()=>original(),async(c,v)=>{
    writes++
    assert.equal(hp(c),18)
    return record(c,v+1)
  })
  await s.start()
  s.dispatch(edit(21))
  s.dispatch(edit(18))
  const result=await s.creator('B',{async commit(source,c){
    assert.equal(source.revision,2)
    return record(c)
  }})(draft())
  assert.equal(result.status,'created')
  assert.equal(writes,1)
  assert.equal(s.snapshot().character.id,'B')
})
