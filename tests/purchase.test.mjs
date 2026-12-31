import test from 'node:test'
import assert from 'node:assert/strict'
import { wololo } from '../src/fixtures/wololo.ts'
import { createSession } from '../src/application/session.ts'
import { preparePurchase } from '../src/features/character/purchase.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'

const point = key => ({kind:'attribute',key})
const vitality = point('vitality')
const presence = {kind:'skill',key:'vitality',index:0,id:'presencia'}
function hero(availableXp=20) {
  const base=structuredClone(wololo)
  base.progression={totalXp:60,availableXp,ethicsXp:2,mentalityXp:6,styleXp:2}
  return base
}

for(const key of ['strength','dexterity','vitality','intelligence','wisdom','energy'])
  test('Compra de un punto con saldo exacto · '+key,()=>{
    const base=hero()
    const before=structuredClone(base)
    const action={type:'BUY_POINT',target:point(key),base}
    const next=characterReducer(base,action)
    assert.deepEqual(base,before)
    assert.equal(next.attributes[key].value,base.attributes[key].value+1)
    assert.deepEqual(next.progression,{...base.progression,availableXp:0})
    assert.equal(next.resources.health.current,35)
    assert.equal(next.resources.mana.current,13)
    assert.equal(characterReducer(next,action),next)
    assert.deepEqual(preparePurchase(base,action.target).candidate,next)
  })

test('Especialización previa, empate, segundo atributo, límite inclusivo y exceso',()=>{
  const base=hero(30)
  const target=point('dexterity')
  assert.equal(preparePurchase(base,target).cost,20)
  base.attributes.dexterity.value=4
  assert.equal(preparePurchase(base,target).cost,25)
  assert.equal(preparePurchase(base,target).candidate.attributes.dexterity.value,5)
  base.attributes.dexterity.value=5
  assert.equal(preparePurchase(base,point('wisdom')).cost,20)
  assert.equal(preparePurchase(base,target).status,'limit')
  assert.equal(preparePurchase(base,target).candidate,base)
  for(const k of ['strength','intelligence','energy']) base.attributes[k].value=1
  assert.equal(preparePurchase(base,target).candidate.progression.availableXp,0)
})

test('Primer punto y máximo inclusivo con XP total y reservas intactas',()=>{
  const base=hero(10)
  const expected=structuredClone(base)
  expected.attributes.vitality.skills[0].value=1
  expected.progression.availableXp=5
  assert.deepEqual(preparePurchase(base,presence).candidate,expected)
  base.attributes.vitality.skills[0].value=3
  const max=preparePurchase(base,presence).candidate
  assert.equal(max.attributes.vitality.skills[0].value,4)
  assert.equal(preparePurchase(max,presence).status,'limit')
  assert.equal(preparePurchase(max,presence).candidate,max)
})

test('Rechazo sin cambios · disponibilidad, referencias, excepciones, precisión',()=>{
  const base=hero(4.99)
  for(const [target,status] of [[presence,'insufficient'],[{...presence,id:'otro'},'missing'],
    [point('toString'),'missing'],[{key:'wisdom',kind:'talent'},'unsupported']]){
    const result=preparePurchase(base,target)
    assert.equal(result.status,status)
    assert.equal(result.candidate,base)
  }
  for(const xp of [Number.MAX_VALUE,Infinity,NaN,-1,0,19.99])
    assert.equal(preparePurchase(Object.assign(base,{progression:{...base.progression,availableXp:xp}}),vitality).candidate,base)
  base.progression.availableXp=20.1
  assert.equal(preparePurchase(base,vitality).candidate.progression.availableXp,0.1)
  base.attributes.vitality.skills[0].value=6
  assert.equal(preparePurchase(base,presence).status,'manual')
  base.attributes.vitality.value=0.25
  assert.equal(preparePurchase(base,vitality).candidate,base)
})

for(const mode of ['lost','retry','diverged','deleted','other']) test('Compra incierta · '+mode,async t=>{
  const base=hero()
  let row={character:base,revision:7}
  let reads=0,writes=0
  const expected=structuredClone(base)
  expected.attributes.vitality.value=3
  expected.progression.availableXp=0
  expected.resources.health.maximum=38
  expected.combat.initiative=9
  const session=createSession(async()=>{
    if(++reads===2) throw Error()
    return row
  },async(character,revision)=>{
    assert.deepEqual(character,expected)
    assert.equal(revision,7)
    if(++writes===1){
      if(mode==='lost') row={character,revision:8}
      if(mode==='diverged') row={character:{...base,money:999},revision:7}
      if(mode==='deleted') row=null
      if(mode==='other') row={character:{...base,id:'otro'},revision:7}
      throw Error()
    }
    return row={character,revision:8}
  })
  t.after(()=>session.dispose())
  await session.start()
  const buy=session.purchaseEditor(), simultaneous=session.purchaseEditor()
  assert.equal(buy(vitality),true)
  assert.equal(simultaneous(presence),false)
  await session.flush()
  assert.equal(buy(vitality),false)
  await session.retry()
  assert.equal(session.snapshot().status,'error')
  assert.equal(writes,1)
  await session.retry()
  const success=['lost','retry'].includes(mode)
  assert.equal(session.snapshot().status,success?'saved':'conflict')
  assert.equal(writes,mode==='retry'?2:1)
  if(success) assert.deepEqual(row.character,expected)
  assert.equal(buy(vitality),false)
})

test('La confirmación rechaza una base alterada durante la revisión',async t=>{
  const base=hero()
  const session=createSession(async()=>({character:base,revision:1}),async()=>assert.fail())
  t.after(()=>session.dispose())
  await session.start()
  const buy=session.purchaseEditor()
  base.progression.availableXp=25
  assert.equal(buy(vitality),false)
})
