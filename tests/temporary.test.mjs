import test from 'node:test'
import assert from 'node:assert/strict'
import { decode, navigate, openDraft, previewKey, startAttempt, steps } from '../src/application/creation/temporary.ts'
import { createEmptyDraft } from '../src/application/creation/draft.ts'

const fresh=()=>startAttempt('new',{kind:'preview'})
function memory(raw=null){
  const values=new Map([['other','untouched']])
  if(raw!==null)values.set(previewKey,raw)
  let writes=0
  return {
    values, writes:()=>writes,
    getItem:key=>values.get(key)??null,
    setItem(key,value){writes++;values.set(key,value)},
    removeItem:key=>values.delete(key),
  }
}

test('Inicialización y navegación independientes',()=>{
  let a=fresh()
  const b=fresh()
  assert.notEqual(a.id,b.id)
  assert.deepEqual(a.draft,createEmptyDraft())
  a.draft.attributes.energy.skills.push({id:null,name:null,value:null})
  assert.deepEqual(b.draft.attributes.energy.skills,[])
  const id=a.id
  for(const s of steps.slice(1))a=navigate(a,s,true)
  a=navigate(a,'identity')
  assert.deepEqual(a.visited,steps)
  assert.deepEqual(a.pending,steps.slice(0,6))
  assert.equal(a.id,id)
  assert.equal(a.draft.mode,'new')
})

test('Valores editables · ida y vuelta sin interpretación',()=>{
  const a=startAttempt('transcription',{kind:'selected',id:'A',revision:4})
  const d=a.draft
  d.identity.name='  Río  '
  d.identity.biography=''
  d.attributes.strength.value=-2
  d.progression.availableXp=0
  d.money='-0,'
  d.inventory.push({id:'i',name:'Ámbar',category:'Objetos Varios',quantity:1,equippedQuantity:0})
  d.miracles.push({id:'manual:a',name:'Aura',source:'Máster'})
  d.ruleModifiers={maxManaBonus:-3}
  a.uncertain=true
  const m=memory(), store=openDraft(()=>m)
  assert.equal(store.recovery.kind,'absent')
  assert.ok(store.save(a))
  assert.ok(store.save(a))
  assert.equal(m.writes(),1)
  assert.deepEqual(openDraft(()=>m).recovery,{kind:'ready',attempt:a})
})

test('Borrador incompleto · no sustituir, borrar solo el propio y no resucitar',()=>{
  const a=fresh(), m=memory(JSON.stringify(a)), store=openDraft(()=>m)
  assert.deepEqual(store.recovery.attempt,a)
  assert.equal(store.save(fresh()),false)
  assert.equal(store.discard(),true)
  assert.equal(store.save(a),false)
  assert.deepEqual([...m.values],[['other','untouched']])
})

test('Cambio externo de la clave entre lectura y escritura',()=>{
  const m=memory(), store=openDraft(()=>m)
  const a=fresh()
  assert.ok(store.save(a))
  const other=JSON.stringify(fresh())
  m.setItem(previewKey,other)
  assert.equal(store.save(a),false)
  assert.equal(store.discard(),false)
  assert.equal(m.getItem(previewKey),other)
})

for(const [field,value] of [
  ['version',2],['draft.mode','unknown'],['step',8],['visited',['identity','identity']],
  ['pending',['combat']],['id',' '],['updated','ayer'],['origin',{kind:'selected',id:'A',revision:0}],
  ['draft.attributes.energy.skills',[{}]],['draft.identity.extra','x'],['draft.inventory',{}],
  ['draft.ruleModifiers',{extra:0}],['uncertain',0],
])test('Formato incompatible · '+field,()=>{
  const a=fresh(), keys=field.split('.'),key=keys.pop()
  keys.reduce((o,k)=>o[k],a)[key]=value
  const raw=JSON.stringify(a),m=memory(raw),store=openDraft(()=>m)
  assert.equal(store.recovery.kind,field==='version'?'version':'invalid')
  assert.equal(store.save(fresh()),false)
  assert.equal(m.getItem(previewKey),raw)
})

test('JSON corrupto y números extremos no se convierten silenciosamente',()=>{
  const m=memory('{'),store=openDraft(()=>m)
  assert.equal(store.recovery.kind,'corrupt')
  assert.equal(store.save(fresh()),false)
  assert.equal(m.getItem(previewKey),'{')
  assert.ok(store.discard())
  const a=fresh()
  for(const token of ['1e400','1e-500','-0','9007199254740993'])
    assert.equal(decode(JSON.stringify(a).replace('"money":null','"money":'+token)).kind,'invalid')
  const writer=openDraft(()=>m)
  for(const value of [Infinity,NaN,-0,2**54,1n,undefined]){
    a.draft.money=value
    assert.equal(writer.save(a),false)
  }
  assert.equal(m.writes(),0)
})

for(const problem of ['ausente','acceso','lectura','cuota','escritura','eliminación','verificación']){
  test('Fallo temporal · '+problem,()=>{
    const a=fresh(),m=memory()
    function fail(){throw new DOMException('fallo',problem==='cuota'?'QuotaExceededError':'SecurityError')}
    if(problem==='lectura')m.getItem=fail
    if(['cuota','escritura'].includes(problem))m.setItem=fail
    if(problem==='verificación')m.setItem=()=>{}
    const store=openDraft(()=>problem==='ausente'?undefined:problem==='acceso'?fail():m)
    if(['ausente','acceso','lectura'].includes(problem))assert.equal(store.recovery.kind,'unavailable')
    if(problem==='eliminación'){
      assert.ok(store.save(a))
      m.removeItem=fail
      assert.equal(store.discard(),false)
      assert.equal(m.getItem(previewKey),JSON.stringify(a))
    }else assert.equal(store.save(a),false)
    a.draft.identity.name='Sigo aquí'
    assert.equal(navigate(a,'attributes').draft.identity.name,'Sigo aquí')
  })
}

function uncertainRemoval(){
  const m=memory(), a=fresh(), store=openDraft(()=>m)
  a.draft.identity.name='Antes'
  assert.ok(store.save(a))
  assert.equal(m.getItem(previewKey),JSON.stringify(a))
  const get=m.getItem, remove=m.removeItem
  let removals=0, fail=false
  m.removeItem=k=>{removals++;remove(k);fail=true}
  m.getItem=k=>{
    if(fail){fail=false;throw Error('lectura posterior')}
    return get(k)
  }
  assert.equal(store.discard(),false)
  assert.equal(m.getItem(previewKey),null)
  assert.equal(m.getItem('other'),'untouched')
  assert.equal(removals,1)
  return {a,store,m,removals:()=>removals}
}

test('INC-C1-01 P-C1-81/82/84/85 · conservar expresamente la edición más reciente',()=>{
  const {a,store,m,removals}=uncertainRemoval()
  a.draft.identity.name='Después'
  assert.equal(store.save(a),false)
  assert.equal(m.writes(),1)
  assert.equal(store.save(a,{explicit:true}),true)
  assert.equal(m.getItem(previewKey),JSON.stringify(a))
  assert.deepEqual(openDraft(()=>m).recovery.attempt,a)
  assert.equal(m.writes(),2)
  assert.equal(removals(),1)
})

test('INC-C1-01 P-C1-83/90 · confirmar ausencia sin repetir remove ni resucitar',()=>{
  const {a,store,m,removals}=uncertainRemoval()
  assert.equal(store.discard(),true)
  assert.equal(store.save(a,{explicit:true}),false)
  assert.equal(store.save(a),false)
  assert.equal(m.getItem(previewKey),null)
  assert.equal(removals(),1)
  assert.equal(m.writes(),1)
})

test('INC-C1-01 P-C1-86/87/88 · una copia distinta bloquea ambas operaciones',()=>{
  const {a,store,m,removals}=uncertainRemoval()
  const other=JSON.stringify(fresh())
  m.setItem(previewKey,other)
  assert.equal(store.discard(),false)
  assert.equal(store.issue,'conflict')
  assert.equal(store.save(a,{explicit:true}),false)
  assert.equal(m.getItem(previewKey),other)
  assert.equal(removals(),1)
  assert.equal(m.writes(),2)
  m.values.delete(previewKey)
  assert.equal(store.save(a,{explicit:true}),false)
  assert.equal(m.getItem(previewKey),null)
})

test('INC-C1-01 P-C1-89 · lecturas fallidas persistentes y recuperación posterior',()=>{
  const {a,store,m,removals}=uncertainRemoval()
  const get=m.getItem
  m.getItem=()=>{throw Error('sin acceso')}
  assert.equal(store.save(a,{explicit:true}),false)
  assert.equal(store.discard(),false)
  assert.equal(store.issue,'uncertain')
  assert.equal(m.writes(),1)
  assert.equal(removals(),1)
  m.getItem=get
  assert.ok(store.save(a,{explicit:true}))
  assert.equal(store.issue,undefined)
  assert.equal(m.getItem('other'),'untouched')
})

test('INC-C1-01 · remove sin efecto mantiene la copia y admite nuevo descarte',()=>{
  const m=memory(), store=openDraft(()=>m), a=fresh()
  assert.ok(store.save(a))
  const remove=m.removeItem
  m.removeItem=()=>{}
  assert.equal(store.discard(),false)
  assert.equal(store.issue,'failed')
  assert.equal(m.getItem(previewKey),JSON.stringify(a))
  m.removeItem=remove
  assert.ok(store.discard())
  assert.equal(m.getItem(previewKey),null)
})
