import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectDraft,fillZeros,parseDecimal} from '../src/application/creation/editor.ts'
import {createEmptyDraft} from '../src/application/creation/draft.ts'
import {draft} from './helpers/creation-input.mjs'
test('C2.1 · preservar la entrada y convertir decimales solo para validar',()=>{
  const d=draft()
  d.money='4,50'
  d.attributes.strength.value='-2'
  const {result}=inspectDraft(d,'id')
  assert.equal(result.character.money,4.5)
  assert.equal(result.character.attributes.strength.value,-2)
  assert.equal(d.money,'4,50')
  for(const value of ['','-','1,','0x10','1e9','Infinity','9007199254740992'])assert.equal(parseDecimal(value),undefined)
})
test('C2.1 · cero explícito y campos vacíos independientes',()=>{
  const d=createEmptyDraft()
  d.progression.totalXp='5,2'
  d.progression.availableXp='-'
  const next=fillZeros(d)
  assert.equal(next.progression.totalXp,'5,2')
  assert.equal(next.progression.availableXp,'-')
  assert.equal(next.money,0)
  assert.equal(d.money,null)
  assert.equal(inspectDraft(next,'id').checks.progression,'error')
})
test('C2.1 · validar independientemente aunque falten otros pasos',()=>{
  const d=createEmptyDraft()
  d.identity=draft().identity
  d.progression.ethicsXp=3
  const r=inspectDraft(d,'id')
  assert.equal(r.checks.identity,'complete')
  assert.equal(r.checks.attributes,'pending')
  assert.equal(r.stats,undefined)
  assert.ok(r.byStep.progression.some(i=>i.code==='REVIEW_COUNTER'))
  assert.equal(r.result.ok,false)
})
test('C2.2 · detectar cantidades y durabilidad incluso con identidad incompleta',()=>{
  const d=draft()
  d.identity.name=null
  d.inventory[0].equippedQuantity='3'
  d.equipment.armor.push({id:'a',name:'Cuero',tier:'1',durability:'-1'})
  const r=inspectDraft(d,'id')
  assert.deepEqual(r.byStep.equipment.map(i=>i.code),['DURABILITY','EQUIPPED'])
  assert.equal(r.checks.identity,'pending')
  assert.equal(r.checks.equipment,'error')
})
test('C2.2 · capacidad manual y milagro individual sin salmo',async()=>{
  const {korPsalms}=await import('../src/domain/uroboros/kor-psalms.ts')
  const {fromCatalog}=await import('../src/application/creation/draft.ts')
  const d=draft()
  const miracle=korPsalms[0].miracles[0]
  d.miracles.push(fromCatalog(miracle))
  const r=inspectDraft(d,'id')
  assert.equal(r.checks.abilities,'warning')
  assert.deepEqual(r.result.character.miracles.map(x=>x.id),['manual:m',miracle.id])
  d.miracles.push(fromCatalog(miracle))
  assert.equal(inspectDraft(d,'id').checks.abilities,'error')
})
test('C2.3 · máximos dinámicos, cero y modificadores del motor',()=>{
  const d=draft(0)
  d.ruleModifiers={maxManaBonus:'2,5',penalty:'1'}
  const {stats,result}=inspectDraft(d,'id')
  assert.equal(result.character.resources.health.current,0)
  assert.equal(result.character.resources.mana.current,stats.maxMana)
  assert.equal(result.character.combat.initiative,stats.initiative)
  assert.equal(result.character.combat.dodge,stats.dodge)
  d.attributes.energy.value='10'
  assert.ok(inspectDraft(d,'id').stats.maxMana>stats.maxMana)
  d.ruleModifiers.penalty='-'
  assert.equal(inspectDraft(d,'id').stats,undefined)
})
test('C2.3 · revisar rangos sin perder otros avisos',()=>{
  const d=draft(9999)
  d.progression.styleXp='1'
  d.identity.name=null
  const r=inspectDraft(d,'id')
  assert.equal(r.checks.combat,'error')
  assert.equal(r.checks.progression,'warning')
  assert.ok(r.byStep.combat.some(i=>i.code==='RESOURCE_RANGE'))
  assert.equal(d.resources.health.current,9999)
})
test('C2.3 · recuperación íntegra en ambas modalidades',async()=>{
  const {decode,startAttempt}=await import('../src/application/creation/temporary.ts')
  for(const mode of ['new','transcription']){
    const a=startAttempt(mode,{kind:'preview'})
    a.draft={...draft(),mode,money:'4,72'}
    const restored=decode(JSON.stringify(a)).attempt
    assert.deepEqual(restored,a)
    assert.equal(inspectDraft(restored.draft,a.id).result.character.money,4.72)
  }
})
test('C2.2 · ficha activa muestra entradas manuales y milagros sueltos',async t=>{
  const {createServer}=await import('vite')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const server=await createServer({cacheDir:'node_modules/.vite-c2-ssr',server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {default:Page}=await server.ssrLoadModule('/src/pages/AbilitiesPage.tsx')
  const {korPsalms}=await import('../src/domain/uroboros/kor-psalms.ts')
  const {fromCatalog}=await import('../src/application/creation/draft.ts')
  const d=draft()
  const psalm=korPsalms[0]
  d.miracles.push(fromCatalog(psalm.miracles[0]))
  d.talents.push({id:'manual:t',name:'Paso libre'})
  d.masteries.push({id:'manual:m',name:'Filo lunar'})
  const {character}=inspectDraft(d,'id').result
  const html=renderToStaticMarkup(createElement(Page,{character}))
  for(const name of ['Paso libre','Filo lunar','Aura',psalm.miracles[0].name])assert.ok(html.includes(name))
  assert.ok(!html.includes('>'+psalm.name+'<'))
})

for(const key of ['quantity','equippedQuantity']){
  test('INC-C2-01 · fracciones de inventario y mensaje de entero · '+key,()=>{
    for(const text of ['1,0000000000000001','2.0000000000000001','9007199254740990,5','1,5','abc']){
      const d=draft()
      d.inventory[0][key]=text
      const r=inspectDraft(d,'id')
      assert.equal(r.result.ok,false)
      const issue=r.byStep.equipment.find(i=>i.path==='inventory[0].'+key)
      assert.match(issue.message,/entero/)
      assert.doesNotMatch(issue.message,/2,5/)
      assert.equal(d.inventory[0][key],text)
    }
    const d=draft()
    d.inventory[0][key]='002,000'
    assert.equal(inspectDraft(d,'id').result.character.inventory[0][key],2)
  })
}
test('INC-C2-01 · decimales reversibles y límites',()=>{
  for(const [text,n] of [['+004,500',4.5],['-.125',-.125],['-0',0],['0,0000001',1e-7],['9007199254740991',Number.MAX_SAFE_INTEGER]]){
    assert.equal(parseDecimal(text),n)
  }
  for(const text of ['1000000000000000,25','0.10000000000000001','-9007199254740991.1','0.'+'0'.repeat(330)+'1']){
    assert.equal(parseDecimal(text),undefined)
  }
})
test('INC-C2-01 · conservar dinero y experiencia originales al recuperar',async()=>{
  const {decode,startAttempt}=await import('../src/application/creation/temporary.ts')
  const a=startAttempt('new',{kind:'preview'})
  a.draft=draft()
  a.draft.money='1000000000000000,25'
  a.draft.progression.totalXp='1.0000000000000001'
  const copy=decode(JSON.stringify(a)).attempt
  const report=inspectDraft(copy.draft,a.id)
  assert.deepEqual(copy,a)
  assert.equal(report.result.ok,false)
  assert.equal(report.byStep.progression.filter(i=>i.code==='PRECISION').length,2)
})
for(const key of ['health','mana']){
  test('INC-C2-02 · límite inferior independiente · '+key,()=>{
    for(const block of [d=>d.attributes.strength.value=null,d=>d.ruleModifiers={penalty:'-'}]){
      for(const value of [-1,'-0,5',0,'99999','maximum']){
        const d=draft()
        block(d)
        d.resources[key].current=value
        const r=inspectDraft(d,'id')
        const negative=value===-1||value==='-0,5'
        assert.equal(r.stats,undefined)
        assert.equal(r.checks.combat,negative || d.ruleModifiers?'error':'pending')
        assert.equal(r.byStep.combat.some(i=>i.path==='ruleModifiers.penalty'),!!d.ruleModifiers)
        assert.equal(r.byStep.combat.filter(i=>i.code==='RESOURCE_RANGE'&&i.path==='resources.'+key+'.current').length,negative?1:0)
      }
    }
    const d=draft()
    d.resources[key].current='99999'
    assert.equal(inspectDraft(d,'id').byStep.combat[0].code,'RESOURCE_RANGE')
  })
}
test('OBS-C2-01 · mensaje visible en edición y revisión de inventario',async t=>{
  const {createServer}=await import('vite')
  const {createElement}=await import('react')
  const {renderToStaticMarkup}=await import('react-dom/server')
  const server=await createServer({cacheDir:'node_modules/.vite-c2-ssr',server:{middlewareMode:true,hmr:false},appType:'custom',optimizeDeps:{noDiscovery:true}})
  t.after(()=>server.close())
  const {Forms,Review}=await server.ssrLoadModule('/src/features/creation/Forms.tsx')
  const d=draft()
  d.inventory[0].quantity='1,0000000000000001'
  d.inventory[0].equippedQuantity='2,1'
  const report=inspectDraft(d,'id')
  for(const component of [Forms,Review]){
    const html=renderToStaticMarkup(createElement(component,{draft:d,step:'equipment',report,update:()=>{}}))
    assert.match(html,/entero positivo/)
    assert.match(html,/entero entre cero/)
    assert.doesNotMatch(html,/por ejemplo 2,5/)
    assert.match(html,/1,0000000000000001/)
  }
})
test('OBS-C2-04 · cantidad equipada negativa independiente del total',()=>{
  for(const total of [null,'','abc']){
    for(const equippedQuantity of ['-1','0','3']){
      const d=draft()
      Object.assign(d.inventory[0],{quantity:total,equippedQuantity})
      const r=inspectDraft(d,'id')
      assert.equal(r.result.ok,false)
      assert.equal(r.byStep.equipment.some(i=>i.code==='EQUIPPED'),equippedQuantity==='-1')
    }
  }
})
