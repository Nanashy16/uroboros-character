import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSession } from '../src/application/session.ts'
import { ordered } from '../src/application/selection.ts'
import { wololo } from '../src/fixtures/wololo.ts'

function fixture(id, name = 'Gemelo', updatedAt = '2026-01-01T10:00:00Z') {
  const character = structuredClone(wololo)
  character.id = id
  character.identity.name = name
  character.resources.health.current = id === 'A' ? 30 : 10
  if (id === 'B') {
    character.resources.mana.current = 1
    character.equipment.armor[0].durability = 1
    character.inventory = []
  }
  return {character, revision:1, updatedAt, deletedAt:null}
}
const edit = value => ({type:'SET_HEALTH', value})

test('Listado vacío, único, bajas, instantes equivalentes y desempate estable sin mutar',()=>{
  const data = [fixture('D'),fixture('C'),fixture('X','Alfa','2026-01-01T11:00:00+01:00'),
    fixture('Z','Otro','2026-01-01T09:30:00-03:00'),fixture('A','Activo','2021-01-01T00:00:00Z'),
    {...fixture('T'),deletedAt:'2026-01-01T10:00:00Z'}]
  const before = structuredClone(data)
  assert.deepEqual(ordered([]),[])
  assert.deepEqual(ordered([data[0]]),[data[0]])
  assert.deepEqual(ordered(data,'A').map(x=>x.character.id),['A','Z','X','C','D'])
  assert.deepEqual(data,before)
})

for (const mode of ['cambio','desmontaje','fallo inicial','fallo posterior','conflicto']) {
  test('30 → 25 → 20 PV · '+mode,{timeout:3000},async()=>{
    const db = {A:fixture('A'),B:fixture('B')}
    const original = structuredClone(db.B)
    const calls = []
    const first = Promise.withResolvers()
    const second = Promise.withResolvers()
    const entered = Promise.withResolvers()
    let selections = 0
    const commit = async (source,id)=>{
      assert.deepEqual(source,db[source.character.id])
      selections++
      return db[id]
    }
    const s = createSession(async()=>db.A,async (character,revision)=>{
      calls.push([character.id,revision,character.resources.health.current])
      if (revision===1) await first.promise
      else { entered.resolve(); await second.promise }
      return db.A = {...db.A,character,revision:revision+1}
    })
    await s.start()
    assert.equal(await s.select('A',assert.fail),true)
    const stale = s.forCurrentCharacter()
    s.dispatch(edit(25))
    const running = s.flush()
    s.dispatch(edit(20))
    const switching = mode==='desmontaje'?s.dispose():s.select('B',commit)
    s.dispatch(edit(12))
    assert.equal(await s.select('C',assert.fail),false)
    if(mode==='fallo inicial') first.reject({code:'STORAGE_ERROR'})
    else first.resolve()
    await running
    if(mode!=='fallo inicial'){
      await entered.promise
      assert.equal(selections,0)
      assert.deepEqual(calls,[['A',1,25],['A',2,20]])
      if(mode==='fallo posterior'||mode==='conflicto')
        second.reject({code:mode==='conflicto'?'REVISION_CONFLICT':'STORAGE_ERROR'})
      else second.resolve()
    }
    const result = await switching
    if(mode==='cambio'){
      assert.equal(result,true)
      assert.deepEqual(s.snapshot().character,original.character)
      await s.select('A',commit)
      stale(edit(12))
      assert.equal(selections,2)
    } else assert.equal(selections,0)
    assert.deepEqual(db.B,original)
    assert.equal(s.snapshot().character.resources.health.current,20)
    if(mode==='cambio'||mode==='desmontaje'){
      assert.equal(db.A.revision,3)
      assert.equal(db.A.character.resources.health.current,20)
      assert.equal(s.hasChanges(),false)
    } else {
      assert.equal(result,false)
      assert.equal(s.hasChanges(),true)
      assert.equal(s.snapshot().status,mode==='conflicto'?'conflict':'error')
    }
  })
}

test('Selección inmediata, destino perdido, reanudación diferida y recuperación explícita',async()=>{
  const a=fixture('A'), b=fixture('B')
  let selected=a
  const s=createSession(async()=>selected,async(character,revision)=>
    selected={...a,character,revision:revision+1})
  await s.start()
  s.dispatch(edit(25))
  s.dispatch(edit(24))
  await assert.rejects(s.select('B',async source=>{
    assert.equal(source.revision,2)
    assert.equal(source.character.resources.health.current,24)
    throw {code:'NOT_FOUND',id:'B'}
  }),{code:'NOT_FOUND'})
  assert.equal(s.snapshot().character.id,'A')
  await s.select('B',async()=>{
    s.resume()
    return selected=b
  })
  selected=a
  await s.resume()
  assert.equal(s.snapshot().status,'conflict')
  await s.recover()
  assert.equal(s.snapshot().character.id,'A')
})

test('Recuperación sin selección y errores previos al commit',async()=>{
  const s=createSession(async()=>null,assert.fail)
  await s.start()
  for(const code of ['STORAGE_ERROR','INVALID_DATA','INVALID_STATE','NOT_FOUND']){
    await assert.rejects(s.select('B',async()=>{throw {code,id:'B'}}),{code})
    assert.equal(s.snapshot().status,'empty')
  }
  assert.equal(await s.select('B',async source=>{
    assert.equal(source,undefined)
    return fixture('B')
  }),true)
})

test('A-01 · la reanudación vacía que descubre A invalida la solicitud de B',async()=>{
  const read=Promise.withResolvers()
  let started=false, commits=0
  const s=createSession(async()=>started?read.promise:null,assert.fail)
  await s.start()
  started=true
  const resume=s.resume()
  const pending=s.select('B',async()=>{commits++;return fixture('B')})
  read.resolve(fixture('A'))
  await resume
  await pending
  assert.equal(commits,0)
  assert.equal(s.snapshot().character.id,'A')
})

test('A-02 · cancelar, confirmar y recuperar tras dos fallos temporales',async()=>{
  for(const kind of ['válida','vacía','huérfana','papelera']){
    let calls=0
    const s=createSession(async()=>{
      calls++
      if(calls===1)return fixture('A')
      if(calls<=3)throw {code:'STORAGE_ERROR'}
      if(kind==='válida')return fixture('B')
      if(kind==='vacía')return null
      throw {code:'INVALID_STATE',id:'ausente'}
    },async()=>{throw {code:'INVALID_STATE',id:'A'}})
    await s.start()
    s.dispatch(edit(20))
    await s.flush()
    await s.recover(false)
    assert.equal(calls,1)
    assert.equal(s.snapshot().status,'conflict')
    await s.recover(true)
    for(let i=0;i<2;i++){
      assert.equal(s.snapshot().code,'STORAGE_ERROR')
      assert.equal(s.snapshot().character.resources.health.current,20)
      assert.equal(s.hasChanges(),true)
      await s.retry()
    }
    assert.equal(s.hasChanges(),false)
    if(kind!=='válida'){
      assert.equal(s.snapshot().status,'empty')
      assert.equal(s.snapshot().character,undefined)
      await s.select('B',async source=>{
        assert.equal(source,undefined)
        return fixture('B')
      })
    }
    assert.equal(s.snapshot().character.id,'B')
  }
})

test('A-04 · recuperación exclusiva e invalidación del selector anterior',async()=>{
  const read=Promise.withResolvers()
  let calls=0
  const s=createSession(async()=>++calls===1?null:read.promise,assert.fail)
  await s.start()
  const stale=s.selector(assert.fail)
  const pending=s.recover()
  assert.equal(s.snapshot().status,'loading')
  await s.recover()
  assert.equal(await stale('B'),false)
  assert.equal(calls,2)
  read.resolve(null)
  await pending
  assert.equal(await stale('B'),false)
  assert.equal(await s.selector(async()=>fixture('B'))('B'),true)
})

test('A-03 · cambio externo mientras termina el guardado propio',async()=>{
  let active='A'
  const gate=Promise.withResolvers()
  const s=createSession(async()=>fixture(active),async(character,revision)=>{
    await gate.promise
    return {...fixture('A'),character,revision:revision+1}
  })
  await s.start()
  s.dispatch(edit(20))
  const pending=s.select('B',async(source,id)=>{
    assert.equal(source.revision,2)
    if(source.character.id!==active)throw {code:'INVALID_STATE',id:source.character.id}
    active=id
    return fixture(id)
  })
  active='C'
  gate.resolve()
  await assert.rejects(pending,{code:'INVALID_STATE'})
  assert.equal(active,'C')
  assert.equal(s.snapshot().status,'conflict')
  assert.equal(s.snapshot().character.resources.health.current,20)
})
