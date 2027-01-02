import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize,deserialize } from '../src/application/exchange/codec.ts'
import { verifySnapshot } from '../src/application/exchange/export.ts'
import { validateCharacterRecord } from '../src/application/persistence/validation/validate-record.ts'
import { createSession } from '../src/application/session.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { convert } from '../src/features/character/conversion.ts'
import { equipmentView,visibleRows } from '../src/domain/uroboros/objects.ts'

const file=JSON.parse(readFileSync(new URL('./fixtures/exchange/character.json',import.meta.url)))
const legacy=file.records[0]
const c=legacy.character
Object.assign(c.inventory[0],{quantity:3,equippedQuantity:1})
const weapon={id:'w',name:'Espada',tier:2,damage:'1d6',impact:4}
const equipped={...c,equipment:{mainHand:weapon,secondaryHand:{...weapon,id:'w2'},
  armor:[{id:'p',name:'Cota',tier:1,durability:7}]}}
const choices=[{source:'reserved:0',newId:'s'},{source:'same'},{source:'extra',newId:'a'}]
const converted=convert(equipped,choices)
const record=character=>({...legacy,character,schemaVersion:2})
const move=(base,m)=>characterReducer(base,{type:'INVENTORY',base,move:m,confirmed:true})
const backup=serialize(file)
const split={kind:'Individualizar',id:'i1',newId:'unit',notes:'Ámbar'}

test('CA05-007 · separar una de tres, modificar, ocupar, liberar y recuperar',()=>{
  const base=convert(c,[])
  const next=move(base,split)
  assert.deepEqual(next.inventory.map(i=>[i.id,i.quantity,i.equippedQuantity]),[['i1',2,1],['unit',1,undefined]])
  assert.equal(move(next,split),next)
  const edit={kind:'Editar',id:'unit',quantity:1,category:'Especial',name:'Ámbar',tier:4,notes:'Marca azul',properties:[{id:'p',name:'Cargas',value:0},{id:'q',name:'Activa',value:false}]}
  const edited=move(next,edit)
  const on=move(edited,{kind:'Asignar',id:'unit',slots:['accessory:0']})
  assert.equal(visibleRows(on)[1].equippedQuantity,1)
  for(const kind of ['Eliminar','Consumir','Incrementar','Equipar'])
    assert.equal(move(on,{kind,id:'unit',amount:1}),on)
  const off=move(on,{kind:'Liberar',id:'unit',amount:1})
  assert.deepEqual(off,edited)
  const doc={...file,formatVersion:2,records:[record(off)]}
  assert.deepEqual(deserialize(serialize(doc)).document,doc)
  assert.deepEqual(off.inventory[1].properties,edit.properties)
  assert.equal(off.inventory[1].notes,'Marca azul')
  assert.deepEqual(off.inventory[0],next.inventory[0])
  const last=move(off,{...split,newId:'second'})
  assert.equal(move(last,{...split,newId:'third'}),last)
  const free=move(last,{kind:'Liberar',id:'i1',amount:1})
  assert.equal(move(free,split).inventory[0].id,'i1')
})

test('Conciliación explícita, dos manos, defensa y conservación de procedencia',()=>{
  assert.equal(typeof convert(equipped,[]),'string')
  assert.equal(typeof convert(equipped,[choices[0],choices[0],choices[2]]),'string')
  assert.equal(typeof convert({...equipped,equipment:{...equipped.equipment,secondaryHand:{...weapon,impact:1}}},choices),'string')
  assert.equal(converted.inventory[0].quantity,2)
  assert.equal(converted.inventory[0].equippedQuantity,0)
  assert.deepEqual(converted.inventory[1].origins,['mainHand','w','secondaryHand','w2'])
  assert.deepEqual(converted.equipment.assignments[0],{itemId:'s',slots:['mainHand','secondaryHand']})
  assert.equal(equipmentView(converted).secondaryHand,undefined)
  assert.equal(equipmentView(converted).mainHand.damage,'1d6')
  const worn=characterReducer(converted,{type:'CHANGE_ARMOR_DURABILITY',id:'a',amount:-1})
  assert.equal(worn.inventory[2].defense.durability,6)
  assert.equal(converted.inventory[2].defense.durability,7)
  const freed=move(worn,{kind:'Liberar',id:'a',amount:1})
  assert.equal(freed.inventory[2].defense.durability,6)
  assert.deepEqual(equipmentView(freed).armor,[])
  assert.deepEqual(converted.combat,c.combat)
  assert.deepEqual(converted.ruleModifiers,c.ruleModifiers)
})

test('V2 · rechazar enlaces rotos, dobles, cantidades, IDs y degradación',()=>{
  for(const mutate of [
    x=>x.equipment.assignments[0].itemId='missing',
    x=>x.equipment.assignments[0].itemId='i1',
    x=>x.equipment.assignments.push({itemId:'s',slots:['secondaryHand']}),
    x=>x.equipment.assignments[1].slots=['mainHand'],
    x=>x.inventory[1].equippedQuantity=1,
    x=>x.inventory[1].quantity=2,
    x=>x.inventory[1].id='a',
    x=>x.inventory[0].equippedQuantity=3,
    x=>x.inventory[0].quantity=0,
  ]){
    const copy=structuredClone(converted)
    mutate(copy)
    assert.equal(validateCharacterRecord(record(copy)).valid,false)
    assert.throws(()=>serialize({...file,formatVersion:2,records:[record(copy)]}))
  }
  assert.throws(()=>serialize({...file,records:[record(converted)]}))
  assert.equal(validateCharacterRecord({...legacy,character:converted}).valid,false)
  assert.equal(validateCharacterRecord(record(c)).valid,false)
})

test('Intercambio mixto, rescate y reversión con copias independientes',async()=>{
  const second=record({...converted,id:'other'})
  const port={inspect:async()=>({active:null,matches:[],original:'missing'}),insert:async(_,__,r)=>copies.push(r)}
  const copies=[]
  const session=createSession(async()=>null,assert.fail)
  await session.start()
  const importer=session.importer(port,()=> 'idle',()=> 'copy'+copies.length)
  const signal=new AbortController().signal
  serialize({...file,formatVersion:2,kind:"collection",records:[legacy,second]})
  const mixed=verifySnapshot('collection',[legacy,second],()=>new Date(),signal)
  assert.equal(deserialize(mixed.bytes()).document.formatVersion,2)
  for(const [index,source] of [legacy,second].entries()){
    const single=verifySnapshot('character',[source],()=>new Date(),signal,'recovery')
    assert.equal(deserialize(single.bytes()).document.formatVersion,source.schemaVersion)
    await importer.open(mixed.bytes())
    const {token}=await importer.preview(index)
    assert.equal((await importer.confirm(token)).status,'confirmed')
    assert.equal(copies[index].schemaVersion,source.schemaVersion)
    assert.deepEqual(copies[index].character,{...source.character,id:'copy'+index})
  }
})

for(const failure of ['normal','aborto','perdida','conflicto','baja','lectura']){
  test('Conversión voluntaria · '+failure,async()=>{
    let stored=structuredClone(legacy),writes=0,reads=0
    const session=createSession(async()=>{
      if(++reads===2 && failure==='lectura')throw {code:'STORAGE_ERROR'}
      return structuredClone(stored)
    },async(character,revision,base)=>{
      assert.deepEqual(base,c)
      if(++writes===1){
        if(failure==='conflicto')stored.character.money++
        if(failure==='baja')stored.deletedAt=stored.updatedAt
        if(['aborto','conflicto','baja'].includes(failure))throw {code:'STORAGE_ERROR'}
      }
      stored={...stored,character,schemaVersion:2,revision:revision+1}
      if(failure==='perdida')throw {code:'STORAGE_ERROR'}
      return structuredClone(stored)
    })
    await session.start()
    const verify=session.conversionEditor()
    assert.equal(verify(serialize({...file,records:[{...legacy,revision:legacy.revision+1}]})),undefined)
    const apply=verify(backup)
    assert.equal(apply([]),true)
    assert.equal(apply([]),false)
    await new Promise(resolve=>setImmediate(resolve))
    if(failure!=='normal')await session.retry()
    if(['conflicto','baja'].includes(failure)){
      assert.equal(session.snapshot().status,'conflict')
      assert.equal(stored.schemaVersion,1)
    }else{
      assert.equal(session.snapshot().status,'saved')
      assert.equal(stored.revision,legacy.revision+1)
      assert.deepEqual(stored.character,convert(c,[]))
      assert.equal(session.conversionEditor(),undefined)
    }
    assert.equal(writes,failure==='aborto'?2:1)
  })
}

test('Conversión · A-B-A invalida la revisión',async()=>{
  const s=createSession(async()=>legacy,assert.fail)
  await s.start()
  const apply=s.conversionEditor()(backup)
  await s.select('B',async()=>({...legacy,character:{...c,id:'B'}}))
  await s.select(c.id,async()=>legacy)
  assert.equal(apply([]),false)
})

const createWeapon=(id,damage)=>({kind:'Crear arma',id,data:{name:'Espada',damage,tier:2,impact:-2},
  category:'Armas',notes:'Original '+id,properties:[{id:'p',name:'Grabado',value:id}]})
const hold=(id,...slots)=>({kind:'Empuñar',id,slots})
const main='mainHand', secondary='secondaryHand'
const both=hold('C',main,secondary)
const swap={kind:'Intercambiar',id:'A',slots:[]}
const arsenal=['A','B','C'].reduce((base,id)=>move(base,createWeapon(id,' Daño '+id+' ')),convert(c,[]))
const armed=move(move(arsenal,hold('A',main)),hold('B',secondary))
const hands=base=>[equipmentView(base).mainHand?.id,equipmentView(base).secondaryHand?.id]

test('CA05-008 · identidad, edición, cambio, intercambio, sustitución y cancelación',()=>{
  assert.equal(move(c,createWeapon('X','a')),c)
  assert.equal(move(armed,createWeapon('A','b')),armed)
  assert.deepEqual(hands(armed),['A','B'])
  const swapped=move(armed,swap)
  assert.deepEqual(hands(swapped),['B','A'])
  assert.deepEqual(deserialize(serialize({...file,formatVersion:2,records:[record(swapped)]})).document.records[0].character,swapped)
  const replace=hold('C',main)
  assert.equal(characterReducer(armed,{type:'INVENTORY',base:armed,move:replace,confirmed:false}),armed)
  const replaced=move(armed,replace)
  assert.deepEqual(hands(replaced),['C','B'])
  assert.equal(replaced.inventory,armed.inventory)
  assert.deepEqual(hands(move(replaced,hold('C',secondary))),[undefined,'C'])
  const edit={...createWeapon('A','  libre\n+? '),kind:'Editar arma'}
  const edited=move(swapped,edit)
  assert.equal(move(edited,edit),edited)
  assert.equal(equipmentView(edited).secondaryHand.damage,edit.data.damage)
  assert.equal(equipmentView(edited).mainHand.damage,' Daño B ')
  assert.deepEqual(edited.inventory[1],{...armed.inventory[1],weapon:{...edit.data,id:'A'}})
})

test('CA05-008 · lote, última pieza, especialización e historia divergente',()=>{
  const free=move(convert(c,[]),{kind:'Liberar',id:'i1',amount:1})
  const piece=move(free,split)
  const specialize={...createWeapon('unit','texto'),kind:'Especializar'}
  assert.equal(move(move(piece,{kind:'Asignar',id:'unit',slots:['container:0']}),specialize).inventory[1].weapon,undefined)
  const specialized=move(piece,specialize)
  assert.equal(specialized.inventory[0].quantity,2)
  assert.equal(specialized.inventory[1].sourceLot,'i1')
  assert.equal(specialized.inventory[1].weapon.damage,'texto')
  const last=move(move(specialized,{...split,newId:'second'}),split)
  assert.equal(move(last,{...specialize,id:'i1'}).inventory[0].weapon.id,'i1')
  const history=structuredClone(converted)
  const row=history.inventory[1]
  Object.assign(row,{tier:7,name:'Alias'})
  row.weapon.id='antiguo'
  const updated=move(history,{...createWeapon('s','manual'),kind:'Editar arma'})
  assert.deepEqual(updated.inventory[1],{...row,category:'Armas',weapon:{...createWeapon('s','manual').data,id:'antiguo'},
    notes:'Original s',properties:createWeapon('s','manual').properties})
  assert.equal(equipmentView(updated).mainHand.id,'s')
  assert.equal(move(history,{...specialize,id:'a'}),history)
})

test('CA05-009 · ocupación única, rechazo, liberación y copia mixta',async()=>{
  for(const action of [hold('i1',main),hold('missing',main),hold('A',secondary,secondary),hold('A','armor:0'),hold('B',secondary)])
    assert.equal(move(armed,action),armed)
  assert.equal(characterReducer(armed,{type:'INVENTORY',base:armed,move:both,confirmed:false}),armed)
  const equipped=move(armed,both)
  assert.deepEqual(equipped,{...armed,equipment:{assignments:[{itemId:'C',slots:[main,secondary]}]}})
  assert.equal(visibleRows(equipped).filter(i=>i.kind==='instance').reduce((n,i)=>n+i.equippedQuantity,0),1)
  assert.deepEqual(hands(equipped),['C',undefined])
  assert.equal(move(equipped,hold('C',secondary,main)),equipped)
  assert.deepEqual(move(equipped,{kind:'Liberar',id:'C',amount:1}),arsenal)
  assert.deepEqual(hands(move(equipped,hold('A',secondary))),[undefined,'A'])
  const mixed=verifySnapshot('collection',[legacy,record({...equipped,id:'second'})],()=>new Date(),new AbortController().signal)
  const session=createSession(async()=>null,assert.fail)
  await session.start()
  let copy
  const importer=session.importer({inspect:async()=>({active:null,matches:[],original:'missing'}),insert:async(_,__,r)=>{copy=r}},()=> 'idle',()=> 'copy')
  await importer.open(mixed.bytes())
  const {token}=await importer.preview(1)
  assert.equal((await importer.confirm(token)).status,'confirmed')
  assert.deepEqual(copy.character,{...equipped,id:'copy'})
})

for(const failure of ['cuota','perdida','conflicto','baja','normal']){
  test('CA05-009 · sustitución y recarga · '+failure,async()=>{
    let stored=record(armed),writes=0
    const read=async()=>structuredClone(stored)
    const s=createSession(read,async(character,revision,base)=>{
      assert.deepEqual(base,armed)
      assert.deepEqual(character,move(armed,both))
      if(++writes===1){
        if(failure==='conflicto')stored.revision++
        if(failure==='baja')stored.deletedAt=stored.updatedAt
        if(['cuota','conflicto','baja'].includes(failure))throw {code:'STORAGE_ERROR'}
      }
      stored={...stored,character,revision:revision+1}
      if(failure==='perdida')throw {code:'STORAGE_ERROR'}
      return read()
    })
    await s.start()
    const apply=s.inventoryEditor()
    assert.equal(apply(both,true),true)
    assert.equal(apply(both,true),false)
    await s.flush()
    if(failure!=='normal')await s.retry()
    assert.equal(writes,failure==='cuota'?2:1)
    if(['conflicto','baja'].includes(failure)){
      assert.equal(s.snapshot().status,'conflict')
      assert.deepEqual(stored.character,armed)
    }else{
      const reopened=createSession(read,assert.fail)
      await reopened.start()
      assert.deepEqual(reopened.snapshot().character,move(armed,both))
      assert.equal(stored.revision,legacy.revision+1)
    }
  })
}
test('CA05-008 · cambio de personaje A-B-A',async()=>{
  const s=createSession(async()=>record(armed),assert.fail)
  await s.start()
  const apply=s.inventoryEditor()
  await s.select('B',async()=>({...legacy,character:{...c,id:'B'}}))
  await s.select(c.id,async()=>record(armed))
  assert.equal(apply(swap,true),false)
})
