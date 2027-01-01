import test from 'node:test'
import assert from 'node:assert/strict'
import { wololo } from '../src/fixtures/wololo.ts'
import { previewResource as preview } from '../src/features/character/resources.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import { createSession } from '../src/application/session.ts'

test('CA05-003 · límites y representación decimal exacta',()=>{
  for(const [base,max,mode,input,result,delta] of [
    [18,20,'Recuperar','7',20,2],[20,20,'Perder','30',0,-20],
    [0,0,'Recuperar','2',0,0],[1,20,'Fijar actual','0',0,-1],
    [0.1,20,'Recuperar','0,2',0.3,0.2],[1,20,'Perder','0.5',0.5,-0.5],
  ]) assert.deepEqual(preview(base,max,mode,input),{result,delta})
  for(const input of ['',' ','1,2.3','1..2','-1','NaN','Infinity','1e309','9'.repeat(400),
    '9007199254740993','0.10000000000000001','0.'+'0'.repeat(324)+'1'])
    assert.ok(preview(1,20,'Fijar actual',input).error,input)
  for(const mode of ['Perder','Recuperar']) assert.ok(preview(1,20,mode,'0').error)
  assert.ok(preview(1,20,'Recuperar','0.00000000000000001').error)
  assert.ok(preview(21,20,'Perder','1').error)
})

test('CA05-004 · bases, N-01 y bono posterior',()=>{
  const c=structuredClone(wololo)
  for(const a of Object.values(c.attributes)) a.value=1
  const s=calculateCharacterStats(c)
  assert.deepEqual([s.baseMaxHealth,s.baseMaxMana],[29,16])
  c.attributes.dexterity.value=3
  c.attributes.intelligence.value=5
  c.ruleModifiers.dodgeEquipmentBonus=2
  const r=calculateCharacterStats(c)
  assert.deepEqual([r.baseDodge,r.dodge,r.initiative],[15,17,8])
})

function record(id='A'){
  const character=structuredClone(wololo)
  character.id=id
  character.resources.health.current=5
  return {character,revision:1,deletedAt:null}
}

for(const key of ['health','mana']) test('CA05-002/003 · solo cambia '+key,async()=>{
  let a=record()
  a.character.resources[key].current=10
  const expected=structuredClone(a.character)
  const s=createSession(async()=>a,async(character,revision)=>a={...a,character,revision:revision+1})
  await s.start()
  for(const [mode,input,result] of [['Perder','7',3],['Recuperar','5',8],['Fijar actual','4',4]]){
    assert.ok(s.resourceEditor(key)(mode,input))
    await s.flush()
    expected.resources[key].current=result
    assert.deepEqual(a.character,expected)
  }
  assert.equal(s.resourceEditor(key)('Fijar actual','4'),false)
  await s.flush()
  assert.equal(a.revision,4)
})

for(const failure of ['antes','después','divergencia','papelera','eliminación','lectura']){
  test('CA05-005 · rápidos, doble envío y fallo '+failure,async()=>{
    let a=record(),writes=0,unreadable=false
    const s=createSession(async()=>{
      if(unreadable)throw {code:'STORAGE_ERROR'}
      return a
    },async(character,revision)=>{
      writes++
      if(writes===2){
        if(failure==='después')a={...a,character,revision:revision+1}
        if(failure==='divergencia')a={...a,character:{...a.character,money:777}}
        if(failure==='papelera')a={...a,deletedAt:'2026-01-01'}
        if(failure==='eliminación')a=null
        unreadable=failure==='lectura'
        throw {code:'STORAGE_ERROR'}
      }
      return a={...a,character,revision:revision+1}
    })
    await s.start()
    const old=s.resourceEditor('health')
    for(const n of [1,1,-1])s.dispatch({type:'SET_HEALTH',value:v=>v+n})
    await s.flush()
    assert.equal(a.character.resources.health.current,6)
    assert.equal(old('Perder','2'),false)
    const apply=s.resourceEditor('health')
    assert.ok(apply('Perder','2'))
    assert.equal(apply('Perder','2'),false)
    await s.flush()
    await s.retry()
    if(unreadable){
      assert.ok(s.hasChanges())
      unreadable=false
      await s.retry()
    }
    if(['divergencia','papelera','eliminación'].includes(failure)){
      assert.equal(s.snapshot().status,'conflict')
      assert.equal(writes,2)
    }else{
      assert.equal(s.snapshot().status,'saved')
      assert.equal(a.character.resources.health.current,4)
      assert.equal(writes,failure==='después'?2:3)
    }
  })
}

test('CA05-005 · A-B-A y base mutada',async()=>{
  const a=record()
  const s=createSession(async()=>a,assert.fail)
  await s.start()
  const apply=s.resourceEditor('health')
  await s.select('B',async()=>record('B'))
  assert.equal(apply('Perder','2'),false)
  await s.select('A',async()=>a)
  assert.equal(apply('Perder','2'),false)
  const stale=s.resourceEditor('health')
  a.character.money++
  assert.equal(stale('Perder','2'),false)
})
