import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { createSession } from '../src/application/session.ts'

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/exchange/character.json',import.meta.url)))
const id='a'
const add={kind:'Añadir',id,name:'Venda',category:'Manual',tier:0,quantity:2}
function apply(base,move,confirmed=false){
  return characterReducer(base,{type:'INVENTORY',base,move:{id,...move},confirmed})
}
const start=apply(fixture().records[0].character,add)

test('CA05-006 · reservas, última unidad y números inválidos',()=>{
  const three=apply(start,{kind:'Incrementar',amount:1})
  const base=apply(three,{kind:'Equipar',amount:2})
  assert.equal(apply(base,{kind:'Retirar',amount:2},true),base)
  assert.equal(apply(base,{...add,kind:'Editar',quantity:1},true),base)
  const two=apply(base,{kind:'Retirar',amount:1})
  assert.deepEqual(two.inventory.at(-1),{...start.inventory.at(-1),equippedQuantity:2})
  const one=apply(apply(two,{kind:'Liberar',amount:1}),{kind:'Consumir'})
  assert.equal(one.inventory.at(-1).quantity,1)
  const free=apply(one,{kind:'Liberar',amount:1})
  for(const move of [{kind:'Retirar',amount:1},{kind:'Consumir'},{kind:'Eliminar'}]){
    assert.equal(apply(one,move,true),one)
    assert.equal(apply(free,move),free)
    assert.deepEqual(apply(free,move,true).inventory,start.inventory.slice(0,-1))
  }
  for(const amount of [0,-1,1.5,NaN,Infinity,Number.MAX_SAFE_INTEGER+1])
    for(const kind of ['Retirar','Incrementar','Equipar','Liberar'])
      assert.equal(apply(base,{kind,amount},true),base)
})

test('CA05-007 · homónimos, edición, CO01 y ExchangeV1',()=>{
  const doc=fixture()
  const base=apply(start,{...add,id:'b'})
  assert.equal(apply(base,add),base)
  const edit={...add,kind:'Editar',tier:2,category:'Otras'}
  const edited=apply(base,edit)
  assert.equal(apply(edited,edit),edited)
  const expected=structuredClone(base)
  Object.assign(expected.inventory.at(-2),{quantity:1,tier:2,category:'Otras'})
  doc.records[0].character=apply(edited,{kind:'Consumir'})
  assert.deepEqual(deserialize(serialize(doc)).document.records[0].character,expected)
  const removed=apply(expected,{kind:'Eliminar'},true)
  assert.deepEqual(removed.inventory.at(-1),base.inventory.at(-1))
  for(const row of [{quantity:0},{quantity:0.1},{equippedQuantity:-1},{id:'a'}]){
    const legacy={...start,inventory:[...start.inventory,{...start.inventory.at(-1),id:'old',...row}]}
    assert.equal(apply(legacy,{kind:'Consumir',id:row.id??'old'},true),legacy)
    assert.deepEqual(apply(legacy,{...add,id:'new'}).inventory.slice(0,-1),legacy.inventory)
  }
})

test('Inventario · A-B-A y base modificada',async()=>{
  const a={character:structuredClone(start),revision:1,deletedAt:null}
  const s=createSession(async()=>a,assert.fail)
  await s.start()
  const old=s.inventoryEditor()
  const move={kind:'Consumir',id}
  await s.select('B',async()=>({...a,character:{...start,id:'B'}}))
  assert.equal(old(move,false),false)
  await s.select(start.id,async()=>a)
  assert.equal(old(move,false),false)
  const stale=s.inventoryEditor()
  a.character.money++
  assert.equal(stale(move,false),false)
})

for(const failure of ['antes','después','divergencia','papelera','eliminación','lectura']){
  test('Inventario, doble envío y fallo '+failure,async()=>{
    let a={character:start,revision:1,deletedAt:null},writes=0,unreadable=false
    const s=createSession(async()=>{
      if(unreadable)throw {code:'STORAGE_ERROR'}
      return a
    },async(character,revision)=>{
      writes++
      if(writes===1){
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
    const apply=s.inventoryEditor()
    const move={kind:'Consumir',id}
    assert.ok(apply(move,false))
    assert.equal(apply(move,false),false)
    await s.flush()
    await s.retry()
    if(unreadable){
      assert.ok(s.hasChanges())
      unreadable=false
      await s.retry()
    }
    if(['divergencia','papelera','eliminación'].includes(failure)){
      assert.equal(s.snapshot().status,'conflict')
      assert.equal(writes,1)
    }else{
      assert.equal(s.snapshot().status,'saved')
      assert.equal(a.character.inventory.at(-1).quantity,1)
      assert.equal(writes,failure==='después'?1:2)
    }
  })
}
