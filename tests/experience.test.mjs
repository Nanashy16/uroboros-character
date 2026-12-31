import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { createSession } from '../src/application/session.ts'
import { counters, prepareGrant, prepareExperience, startExperience } from '../src/features/character/experience.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { wololo } from '../src/fixtures/wololo.ts'

for (const key of counters) test('XP · corrección independiente de ' + key,()=>{
  const base=structuredClone(wololo)
  base.progression.mentalityXp=Number.MAX_VALUE
  const expected=structuredClone(base)
  expected.progression[key]=-2.75
  Object.freeze(base.progression)
  const draft={...startExperience(base),[key]:'-2,75'}
  const action={type:'EDIT_EXPERIENCE',base,draft}
  const next=characterReducer(base,action)
  assert.deepEqual(next,expected)
  assert.equal(characterReducer(next,action),next)
  assert.equal(next.attributes,base.attributes)
})

test('XP · rechazo atómico de vacío, formato, desbordamiento y pérdida de precisión',()=>{
  const draft=startExperience(wololo)
  for(const styleXp of ['',' ','NaN','Infinity','1,2.3','1e400','9'.repeat(400),'9007199254740993','0.10000000000000001','0.'+'0'.repeat(400)+'1']){
    const result=prepareExperience(wololo,{...draft,totalXp:'0',styleXp})
    assert.ok(result.errors.styleXp)
    assert.equal(result.candidate,wololo)
  }
})

test('XP · variación exacta, cero y copia ExchangeV1',()=>{
  const {document}=deserialize(readFileSync(new URL('./fixtures/exchange/character.json',import.meta.url)))
  const base=document.records[0].character
  base.progression.ethicsXp=0.1
  const expected=structuredClone(base)
  Object.assign(expected.progression,{totalXp:0,ethicsXp:0.3,availableXp:-3.5})
  const result=prepareExperience(base,{...startExperience(base),totalXp:'0',ethicsXp:'0,3',availableXp:'-3.5'})
  assert.ok(result.differences.some(d=>d.endsWith('(+0.2)')))
  document.records[0].character=result.candidate
  assert.deepEqual(deserialize(serialize(document)).document.records[0].character,expected)
})

test('XP · sin cambios, doble confirmación, fallo de escritura y reintento',async t=>{
  const writes=[]
  const session=createSession(async()=>({character:wololo,revision:3}),async(character,revision)=>{
    writes.push({character,revision})
    if(writes.length===1) throw Error()
    return {character,revision:4}
  })
  t.after(()=>session.dispose())
  await session.start()
  const commit=session.experienceEditor()
  const draft=startExperience(wololo)
  assert.equal(commit(draft),false)
  await session.flush()
  assert.equal(writes.length,0)
  draft.styleXp='8'
  assert.equal(commit(draft),true)
  assert.equal(commit(draft),false)
  await session.flush()
  assert.equal(session.snapshot().status,'error')
  assert.equal(commit(draft),false)
  await session.retry()
  assert.equal(session.snapshot().status,'saved')
  assert.equal(writes.length,2)
  assert.deepEqual(writes[0],writes[1])
  assert.equal(writes[1].character.progression.styleXp,8)
})

for(const [field,traits] of Object.entries({
  ethics:['Bueno','Neutral','Malvado'],mentality:['Legal','Neutral','Caótica'],style:['Habilidades','Mixto','Combate'],
})) test('VLatest · matriz de cinco saldos para '+field,()=>{
  const key=field+'Xp'
  for(const [index,trait] of traits.entries()){
    const base=structuredClone(wololo)
    base.identity[field]=trait
    base.progression={totalXp:50,availableXp:10,ethicsXp:4,mentalityXp:2,styleXp:6}
    const expected=structuredClone(base)
    expected.progression[key]+=index===1?1:2
    assert.deepEqual(prepareGrant(base,key).candidate,expected)
    base.progression[key]=index===1?9:8
    assert.equal(prepareGrant(base,key).candidate.progression[key],10)
    base.progression[key]+=0.1
    assert.equal(prepareGrant(base,key).candidate,base)
    base.progression[key]=Number.MAX_VALUE
    assert.equal(prepareGrant(base,key).candidate,base)
    base.progression[key]=0
    base.identity[field]='Personalizada'
    assert.equal(prepareGrant(base,key).candidate,base)
  }
})

for(const mode of ['lost','conflict','absent']) test('Concesión · respuesta incierta y lectura fallida · '+mode,async t=>{
  let record={character:wololo,revision:1}
  let reads=0,writes=0
  const session=createSession(async()=>{
    if(++reads===2) throw Error()
    return record
  },async(character,revision)=>{
    assert.equal(revision,record.revision)
    assert.equal(character.progression.ethicsXp,2)
    if(++writes===1){
      if(mode!=='absent') record={character:mode==='lost'?character:wololo,revision:2}
      throw Error()
    }
    return record={character,revision:2}
  })
  t.after(()=>session.dispose())
  await session.start()
  const grant=session.grantEditor()
  assert.equal(grant('ethicsXp'),true)
  assert.equal(grant('ethicsXp'),false)
  await session.flush()
  await session.retry()
  assert.equal(writes,1)
  assert.equal(session.snapshot().status,'error')
  await session.retry()
  assert.equal(session.snapshot().status,mode==='conflict'?'conflict':'saved')
  assert.equal(writes,mode==='absent'?2:1)
  assert.equal(grant('ethicsXp'),false)
})
