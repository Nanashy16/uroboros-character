import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { prepareAttributes, startAttributes } from '../src/features/character/attributes.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import { wololo } from '../src/fixtures/wololo.ts'

for (const [key,expected] of Object.entries({
  strength:[37,13,8,16], dexterity:[36,13,10,17], vitality:[38,13,9,16],
  intelligence:[36,15,8,16], wisdom:[37,14,8,16], energy:[35,16,9,16],
})) test('Corrección manual sin rellenar recursos · '+key,()=>{
  const base=structuredClone(wololo)
  const draft=startAttributes(base)
  draft[key].value=String(base.attributes[key].value+1)
  const result=prepareAttributes(base,draft)
  const next=characterReducer(base,{type:'EDIT_ATTRIBUTES',base,draft,accepted:false})
  assert.deepEqual(next,result.candidate)
  const {health,mana}=next.resources
  assert.deepEqual([health.maximum,mana.maximum,next.combat.initiative,next.combat.dodge],expected)
  assert.deepEqual([health.current,mana.current],[35,13])
  assert.deepEqual(base,wololo)
  assert.deepEqual(next.progression,base.progression)
  assert.equal(characterReducer(next,{type:'EDIT_ATTRIBUTES',base,draft,accepted:true}),next)
})

test('Valores históricos, cero, coma decimal y errores sin escrituras',()=>{
  const base=structuredClone(wololo)
  base.attributes.energy.value=-1.25
  base.attributes.strength.skills[0].value=-0.5
  const draft=startAttributes(base)
  assert.equal(prepareAttributes(base,draft).candidate,base)
  for(const raw of ['',' ','NaN','0x12','1e999','1e-999','1.2.3','2x']){
    draft.energy.value=raw
    const result=prepareAttributes(base,draft,true)
    assert.ok(result.errors.energy)
    assert.equal(result.candidate,base)
  }
  draft.energy.value='0'
  draft.strength.value='1,5'
  const {candidate}=prepareAttributes(base,draft)
  assert.equal(candidate.attributes.energy.value,0)
  assert.equal(candidate.attributes.strength.value,1.5)
  assert.equal(candidate.attributes.strength.skills[0].value,-0.5)
})

test('Corrección conjunta de máximos, consentimiento y mínimo del motor',()=>{
  const draft=startAttributes(wololo)
  draft.intelligence.value='-50'
  const result=prepareAttributes(wololo,draft)
  assert.equal(result.adjustments.length,2)
  assert.equal(result.candidate,wololo)
  const next=prepareAttributes(wololo,draft,true).candidate
  for(const resource of Object.values(next.resources)) assert.deepEqual(resource,{current:0,maximum:0})
})

test('Modificadores, redondeo previo N-01 y actuales compatibles',()=>{
  const base=structuredClone(wololo)
  base.ruleModifiers={...base.ruleModifiers,penalty:1,maxHealthBonus:4,maxHealthReduction:2,
    maxHealthMultiplier:2,maxManaBonus:2,maxManaReduction:1,maxManaMultiplier:0.5,
    initiativeBonus:3,initiativeReduction:1,dodgeTemporaryBonus:1.5,dodgeReduction:1}
  base.resources.mana.current=4
  const draft=startAttributes(base)
  draft.intelligence.value='-1'
  draft.dexterity.value='2'
  const {candidate:n,adjustments}=prepareAttributes(base,draft)
  assert.deepEqual(adjustments,[])
  assert.deepEqual(n.ruleModifiers,base.ruleModifiers)
  assert.deepEqual([n.resources.health.maximum,n.resources.mana.maximum,n.combat.initiative,n.combat.dodge],[70,6,7,13.5])
  assert.equal(n.resources.mana.current,4)
  assert.equal(calculateCharacterStats(n).dodge,n.combat.dodge)
})

test('ExchangeV1 · alta, retirada y cambio de habilidad conservan el resto',()=>{
  const {document}=deserialize(readFileSync(new URL('./fixtures/exchange/character.json',import.meta.url)))
  const base=document.records[0].character
  base.attributes.dexterity=structuredClone(wololo.attributes.dexterity)
  const draft=startAttributes(base)
  const list=draft.dexterity.skills
  const id=list[0].id
  list[0].name='Acrobacias'
  list[0].value='8'
  list.splice(1,1)
  list.push({original:null,id:'nueva',name:'Personalizada',value:'0'})
  const result=prepareAttributes(base,draft)
  assert.ok(result.warnings.some(w=>w.includes('Acrobacias')))
  assert.ok(result.differences.some(d=>d.includes('Retirar')))
  const expected=structuredClone(base)
  const skills=expected.attributes.dexterity.skills
  skills[0]={id,name:'Acrobacias',value:8}
  skills.splice(1,1)
  skills.push({id:'nueva',name:'Personalizada',value:0})
  assert.deepEqual(result.candidate,expected)
  document.records[0].character=result.candidate
  assert.deepEqual(deserialize(serialize(document)).document.records[0].character,expected)
})

test('No se permiten referencias alteradas, duplicadas ni altas incompletas',()=>{
  for(const change of [
    d=>d.strength.skills.push(d.strength.skills[0]),
    d=>d.strength.skills.push(d.energy.skills.pop()),
    d=>d.strength.skills.push({...d.strength.skills[0],original:null}),
    d=>d.strength.skills[0].name=' ',
    d=>d.strength.skills[0].value='',
  ]){
    const d=startAttributes(wololo)
    d.strength.value='1'
    change(d)
    const result=prepareAttributes(wololo,d,true)
    assert.ok(Object.keys(result.errors).length)
    assert.equal(result.candidate,wololo)
  }
})
