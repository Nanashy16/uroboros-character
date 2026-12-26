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

// INC-B01. La segunda lectura queda bajo control de la prueba, sin temporizadores.
async function duringResume(initial=original()) {
  const gate=Promise.withResolvers()
  const commits=[]
  let reads=0, writes=0
  const s=createSession(async()=>{
    reads++
    if(reads===2)return gate.promise
    return structuredClone(initial)
  },async()=>{writes++;throw Error('guardado inesperado')})
  await s.start()
  const before=s.snapshot()
  const reading=s.resume()
  assert.equal(reads,2)
  const confirm=s.creator('B',{
    async commit(source,c){
      commits.push({source,id:c.id})
      return record(c)
    },
    inspect:assert.fail,
  })
  const input=draft(), copy=structuredClone(input)
  const attempt=()=>confirm(input)
  function verify(expected,status,id,expectedA=initial){
    assert.deepEqual(commits,expected)
    assert.equal(writes,0)
    assert.deepEqual(input,copy)
    assert.equal(s.snapshot().status,status)
    assert.equal(s.snapshot().character?.id,id)
    if(id==='A')assert.deepEqual(s.snapshot().character,expectedA.character)
    if(id==='B')assert.deepEqual(s.snapshot().character,character('B'))
  }
  verify([],before.status,initial?.character?.id)
  return {s,gate,reading,attempt,verify}
}

const fromA={kind:'selected',id:'A',revision:1}
const created={status:'created',id:'B'}
const blocked={status:'blocked',id:'B'}

test('INC-B01 P-B91/93/105 · mismo A y revisión, confirmar dos veces tras resume',async()=>{
  const {gate,reading,attempt,verify}=await duringResume()
  gate.resolve(original())
  await reading
  verify([],'saved','A')
  const results=[await attempt(),await attempt()]
  assert.deepEqual(results,[created,blocked])
  verify([{source:fromA,id:'B'}],'saved','B')
})

for(const [label,initial,source,status] of [
  ['P-B92/99 · dos pulsaciones',original(),fromA,'saved'],
  ['P-B101 · primera instalación','new',{kind:'first'},'new'],
  ['P-B102 · sin selección',null,{kind:'empty'},'empty'],
])test('INC-B01 '+label,async()=>{
  const {gate,reading,attempt,verify}=await duringResume(initial)
  assert.deepEqual(await Promise.all([attempt(),attempt()]),[blocked,blocked])
  verify([],status,initial?.character?.id)
  gate.resolve(structuredClone(initial))
  await reading
  verify([],status,initial?.character?.id)
  assert.deepEqual(await Promise.all([attempt(),attempt()]),[created,blocked])
  verify([{source,id:'B'}],'saved','B')
})

for(const [label,result,status,code] of [
  ['P-B94 · revisión externa',record(character('A',22),2),'saved',undefined],
  ['P-B95 · otra selección',record(character('C')),'conflict','INVALID_STATE'],
  ['P-B96 · desaparecido',null,'conflict','NOT_FOUND'],
  ['P-B96 · papelera',{...original(),deletedAt:date},'conflict','INVALID_STATE'],
])test('INC-B01 '+label,async()=>{
  const {s,gate,reading,attempt,verify}=await duringResume()
  gate.resolve(result)
  await reading
  assert.deepEqual(await attempt(),blocked)
  assert.equal(s.snapshot().code,code)
  verify([],status,'A',status==='saved'?result:original())
  await s.recover()
  assert.deepEqual(await attempt(),blocked)
  verify([],'saved','A')
})

test('INC-B01 P-B97/98/104 · retry tras fallo temporal conserva la función y el ID',async()=>{
  const {s,gate,reading,attempt,verify}=await duringResume()
  gate.reject({code:'STORAGE_ERROR'})
  await reading
  assert.equal(s.snapshot().code,'STORAGE_ERROR')
  assert.deepEqual(await attempt(),blocked)
  verify([],'error','A')
  await s.retry()
  verify([],'saved','A')
  assert.deepEqual(await attempt(),created)
  assert.deepEqual(await attempt(),blocked)
  verify([{source:fromA,id:'B'}],'saved','B')
})

test('INC-B01 P-B100 · desmontaje con lectura pendiente',async()=>{
  const {s,gate,reading,attempt,verify}=await duringResume()
  const closing=s.dispose()
  assert.deepEqual(await attempt(),blocked)
  gate.resolve(original())
  await Promise.all([reading,closing])
  assert.deepEqual(await attempt(),blocked)
  verify([],'saved','A')
})

test('INC-B01 P-B103/105 · vacío que descubre C no autoriza crear desde C',async()=>{
  const {s,gate,reading,attempt,verify}=await duringResume(null)
  gate.resolve(record(character('C')))
  await reading
  assert.deepEqual(await attempt(),blocked)
  verify([],'saved','C')
  await s.recover()
  assert.deepEqual(await attempt(),blocked)
  verify([],'empty',undefined)
})
