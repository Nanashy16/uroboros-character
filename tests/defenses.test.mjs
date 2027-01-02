import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize,deserialize } from '../src/application/exchange/codec.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { prepareInventory } from '../src/features/character/inventory.ts'
import { status,values } from '../src/features/character/defenses.ts'

const file=JSON.parse(readFileSync(new URL('./fixtures/exchange/character.json',import.meta.url)))
const legacy=file.records[0]
const base={...legacy.character,equipment:{assignments:[]},inventory:['a','b','c'].map(id=>({
  kind:'instance',id,name:'Cota',quantity:1,category:'Equipo',origins:[],properties:[{id:'p',name:'Marca',value:false}]
}))}
const edit=(id,type='Casco',max='3',current=1)=>({kind:'Protección',id,name:'Cota',tier:0,current,details:[type,max,'2','4','1']})
const place=(id,slot='armor:0')=>({kind:'Colocar',id,slot})
const adjust=current=>({kind:'Durabilidad',id:'a',current})
const apply=(c,move,confirmed=true)=>characterReducer(c,{type:'INVENTORY',base:c,move,confirmed})
const worn=apply(apply(base,edit('a')),place('a'))

test('CA05-010 · 1 → 0 → reparación sin cambiar identidad, posición ni propiedades',()=>{
  const broken=apply(worn,adjust(0))
  const expected=structuredClone(worn)
  expected.inventory[0].defense.durability=0
  assert.deepEqual(broken,expected)
  assert.equal(status(0,values(broken.inventory[0])),'Agotada')
  assert.deepEqual(apply(broken,adjust(1)),worn)
  const doc={...file,formatVersion:2,records:[{...legacy,schemaVersion:2,character:broken}]}
  assert.deepEqual(deserialize(serialize(doc)).document,doc)
})
test('CA05-010 · máximo declarado, entradas inválidas y máximo desconocido',()=>{
  for (const n of [-1,NaN,Infinity,4,2**54]) assert.equal(apply(worn,adjust(n)),worn)
  assert.equal(apply(worn,adjust(1.5)).inventory[0].defense.durability,1.5)
  assert.equal(apply(worn,adjust(3)).inventory[0].defense.durability,3)
  const unknown=apply(worn,edit('a','Casco',''))
  assert.equal(values(apply(unknown,adjust(100)).inventory[0])[1],'')
  assert.equal(apply(worn,edit('a','Casco','-1')),worn)
  assert.equal(characterReducer(worn,{type:'CHANGE_ARMOR_DURABILITY',id:'a',amount:3}),worn)
})
test('CA05-010 · cero nominal, dos anillos incluso por asignación genérica',()=>{
  let c=base
  for (const id of ['a','b','c']) c=apply(c,edit(id,'Anillo','0',0))
  assert.equal(status(0,values(c.inventory[0])),'Cero nominal')
  assert.equal(apply(c,adjust(1)),c)
  c=apply(apply(c,place('a')),place('b','armor:1'))
  assert.equal(c.equipment.assignments.length,2)
  assert.equal(apply(c,place('c','armor:2')),c)
  assert.equal(apply(c,{kind:'Asignar',id:'c',slots:['armor:2']}),c)
  assert.equal(apply(c,place('c')).equipment.assignments.length,2)
})
test('CA05-010 · homónimos, cancelación, sustitución, liberación y manos',()=>{
  const c=apply(worn,edit('b'))
  assert.deepEqual(prepareInventory(c,place('b')).displaced,['a'])
  assert.equal(apply(c,place('b'),false),c)
  assert.equal(apply(c,place('b','mainHand')),c)
  assert.equal(apply(c,place('a','armor:1')),c)
  const replaced=apply(c,place('b'))
  assert.deepEqual(replaced.equipment.assignments,[{itemId:'b',slots:['armor:0']}])
  assert.deepEqual(apply(apply(replaced,{kind:'Liberar',id:'b',amount:1}),place('a')),c)
})
test('CA05-011 · combate manual intacto, siete escuelas, doble envío y cambio de ficha',()=>{
  const action={type:'INVENTORY',base:worn,move:adjust(0),confirmed:true}
  const c=characterReducer(worn,action)
  assert.equal(c.combat,base.combat)
  assert.equal(Object.keys(c.combat.magicalProtection).length,7)
  assert.equal(characterReducer(c,action),c)
  const other=structuredClone(worn)
  assert.equal(characterReducer(other,action),other)
})
test('CA05-010 · desgaste V1 reversible sin conversión',()=>{
  const c={...legacy.character,equipment:{armor:[{id:'a',name:'A',tier:0,durability:1}]}}
  const exhausted=apply(c,adjust(0))
  assert.equal(exhausted.equipment.armor[0].durability,0)
  assert.deepEqual(apply(exhausted,adjust(1)),c)
  assert.equal(apply(c,edit('a')),c)
})
