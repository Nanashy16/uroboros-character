import test from 'node:test'
import assert from 'node:assert/strict'
import {createSession} from '../src/application/session.ts'
import {beginCreation,compatible} from '../src/application/creation/coordinator.ts'
import {startAttempt} from '../src/application/creation/temporary.ts'
import {draft} from './helpers/creation-input.mjs'

async function setup({memory=false,lost=false,abort=false}={}){
  let raw=null,record=null,writes=0,unreadable=false
  const access=()=>{
    if(memory)throw Error('sessionStorage')
    return {getItem:()=>raw,setItem:(_,v)=>{raw=v},removeItem:()=>{throw Error('remove')}}
  }
  const session=createSession(async()=>record??'new',assert.fail)
  await session.start()
  const port={
    async commit(_,character){
      writes++
      if(!abort)record={character,revision:1,createdAt:'2026-01-01T00:00:00Z',updatedAt:'2026-01-01T00:00:00Z',schemaVersion:1,deletedAt:null}
      if(lost)throw Error('lost')
      return record
    },
    async inspect(){
      if(unreadable)throw Error('read')
      return {record,active:record?.character.id??null}
    }
  }
  const c=beginCreation(session,port,access)
  const a={...startAttempt('transcription',c.origin,c.id),draft:draft()}
  return {a,c,session,writes:()=>writes,raw:()=>JSON.parse(raw),fail:v=>{unreadable=v}}
}

test('C3 23, 45 · doble envío y fallo de limpieza conservan una sola ficha',async()=>{
  const {a,c,writes,raw}=await setup()
  const pending=c.submit(a,false)
  assert.equal((await c.submit(a,false)).status,'blocked')
  assert.equal((await pending).status,'created')
  assert.equal(c.storage.discard(),false)
  assert.ok(raw().uncertain)
  assert.equal((await c.submit(a,false)).status,'blocked')
  assert.equal(writes(),1)
})

test('C3 DC3-05 · solo una confirmación específica permite trabajar en memoria',async()=>{
  const {a,c,writes}=await setup({memory:true})
  assert.equal((await c.submit(a,false)).status,'memory')
  assert.equal(writes(),0)
  assert.equal((await c.submit(a,true)).status,'created')
  assert.equal(writes(),1)
})

test('C3 39–41 · respuesta perdida y lectura fallida, recuperar sin insertar',async()=>{
  const {a,c,writes,raw,fail,session}=await setup({lost:true})
  fail(true)
  assert.equal((await c.submit(a,false)).status,'uncertain')
  assert.equal(await c.inspect(raw()),'unreadable')
  assert.equal((await c.submit(a,false)).status,'blocked')
  fail(false)
  assert.equal(await c.inspect(raw()),'match')
  assert.equal(session.snapshot().character,undefined)
  assert.ok(await c.openExisting(raw()))
  assert.equal(session.snapshot().character.id,a.id)
  assert.equal(writes(),1)
})

test('C3 38–39 · ausencia comprobada solo permite revisar con el mismo ID',async()=>{
  const {a,c,writes,raw}=await setup({lost:true,abort:true})
  await c.submit(a,false)
  assert.equal(await c.inspect(raw()),'absent')
  const next=await c.reviewAgain(raw())
  assert.equal(next.id,a.id)
  assert.equal(next.uncertain,false)
  assert.equal(writes(),1)
})

test('C3 08, 42 · no transferir entre orígenes, revisiones ni previsualización',async()=>{
  const {a,c,writes}=await setup()
  const selected={kind:'selected',id:'A',revision:1}
  for(const origin of [{kind:'preview'},{kind:'empty'},selected,{kind:'orphan',id:'A'}])
    assert.equal((await c.submit({...a,origin},true)).status,'blocked')
  assert.equal(compatible(selected,{...selected,revision:2}),false)
  assert.equal(compatible(selected,{...selected,id:'B'}),false)
  assert.equal(writes(),0)
})
