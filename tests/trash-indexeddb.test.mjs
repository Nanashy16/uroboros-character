import test from 'node:test'
import assert from 'node:assert/strict'
import { origin, profile, session } from './helpers/chrome.mjs'
import { character } from './helpers/creation-input.mjs'

async function install(input) {
  const api = await import('/src/infrastructure/local/character-repository.ts')
  const check = (ok, label) => { if (!ok) throw Error(label) }
  const equal = (a,b,label) => check(JSON.stringify(a) === JSON.stringify(b), label)
  const ref = {id:'A',revision:1}
  const cmd = (operation,id='B',active=ref) => ({operation,id,revision:operation==='move'?1:2,active})
  const key = ['retiredCharacterId','B']
  const choice = 'activeCharacterId'
  async function raw(n, edit) {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(n)
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result
        const tx=db.transaction(['characters','settings'],edit?'readwrite':'readonly')
        const c=tx.objectStore('characters'), s=tx.objectStore('settings')
        edit?.(c,s)
        const rows=c.getAll(), keys=s.getAllKeys(), values=s.getAll()
        tx.onabort=()=>reject(tx.error)
        tx.oncomplete=()=>{
          db.close()
          resolve([db.version,[...db.objectStoreNames],c.keyPath,s.keyPath,rows.result,keys.result,values.result])
        }
      }
    })
  }
  async function setup(n,trash=false,only=false) {
    const r=api.createIndexedDbCharacterRepository(n)
    await api.loadSession(()=>({...input,id:'A'}),n)
    if(!only) for(const id of ['B','C',' B ']) await r.save({...input,id},null)
    if(trash) await r.moveToTrash('B',1)
    await raw(n,(_,s)=>s.put({keep:true},'other'))
    return r
  }
  async function failure(p,code) {
    try { await p } catch(e) { return equal(e.code,code,'error '+e.code) }
    throw Error('Se esperaba '+code)
  }
  async function reject(n,command,code,status='rejected') {
    const before=await raw(n)
    const result=await api.localTrash(n).commit(command)
    equal([result.status,result.error?.code],[status,code],n+' '+JSON.stringify(result))
    equal(await raw(n),before,n+' parcial')
  }
  async function act(n,op) {
    const r=api.createIndexedDbCharacterRepository(n)
    try {
      if(op==='save'||op==='source') await r.save({...input,id:op==='source'?'A':'B',money:8},1)
      else if(op==='select') await api.selectSession({character:input,revision:1},'B',n)
      else if(op==='switch') await r.setActiveCharacterId('C')
      else {
        const result=await api.localTrash(n).commit(op==='other'
          ?cmd('move','C'):cmd(op))
        return result.status==='confirmed'?'ok':result.error.code
      }
      return 'ok'
    } catch(e) { return e.code }
  }
  Object.assign(window,{api,input,check,equal,ref,cmd,key,choice,raw,setup,failure,reject,act})
}

async function cycle(n,active,only) {
  const r=await setup(n,false,only), port=api.localTrash(n)
  if(!active) await r.setActiveCharacterId(null)
  const id=only?'A':'B', old=await r.getById(id)
  const before=await raw(n)
  equal(before.slice(0,4),[2,['characters','settings'],'character.id',null],'A57')
  const command=cmd('move',id,active?{...ref}:null)
  const pending=port.commit(command)
  command.id='C'
  command.operation='delete'
  command.revision=9
  if(command.active) command.active.revision=8
  const moved=await pending
  const selected=active&&!only?'A':null
  equal([moved.status,moved.selected,await r.getActiveCharacterId()],['confirmed',selected,selected],'A03-06 A40')
  const b=await r.getById(id)
  const now=b.updatedAt
  equal(new Date(now).toISOString(),now,'UTC')
  equal(b,{...old,revision:2,updatedAt:now,deletedAt:now},'A07-10')
  equal(moved.record,b,'A02')
  equal((await port.inspect(id)).target,{state:'trash',record:b},'trash')
  equal(await r.list('trash'),[b],'A01')
  equal(await r.list(),before[4].filter(x=>x.character.id!==id),'A01 disponibles')
  const origin=selected?ref:null
  await raw(n,c=>c.put({...b,updatedAt:'1900-01-01T00:00:00Z',deletedAt:'1900-01-01T00:00:00Z'}))
  equal((await r.list('trash')).length,1,'A58')
  const restored=await port.commit(cmd('restore',id,origin))
  const current=await r.getById(id)
  check(current.updatedAt!=='1900-01-01T00:00:00Z','fecha')
  equal(current,{...old,revision:3,updatedAt:current.updatedAt},'A13-14')
  equal([restored.status,restored.record,await r.getActiveCharacterId()],['confirmed',current,selected],'A11-12')
  equal((await port.inspect(id)).target.state,'available','disponible')
  await failure(r.save(old.character,1),'REVISION_CONFLICT')
  if(only) await r.setActiveCharacterId(id)
  if(only) await failure(api.saveSession(old.character,1,n),'REVISION_CONFLICT')
  await reject(n,{...cmd('move',id,only?ref:origin),revision:1},'REVISION_CONFLICT')
}

async function removal() {
  const n='delete',r=await setup(n,true), port=api.localTrash(n)
  const before=await raw(n)
  const outcome=await port.commit(cmd('delete'))
  equal([outcome.status,outcome.record,outcome.selected],['confirmed',null,'A'],'A15')
  const expected=structuredClone(before)
  expected[4]=expected[4].filter(x=>x.character.id!=='B')
  expected[5].push(key)
  expected[6].push(true)
  equal(await raw(n),expected,'A55-57')
  check(expected[6].includes('done'),'firstInstall')
  equal(await r.getById('B'),null,'ausente')
  equal(await r.list('trash'),[],'papelera')
  equal(await r.list(),expected[4],'terceros')
  const b={...input,id:'B'}
  await failure(r.save(b,null),'DUPLICATE_ID')
  await failure(api.createAndSelectSession({kind:'selected',...ref},b,n),'DUPLICATE_ID')
  await failure(r.save(b,1),'NOT_FOUND')
  await failure(api.saveSession(b,1,n),'INVALID_STATE')
  await reject(n,cmd('restore'),'NOT_FOUND')
  const proto=IDBDatabase.prototype, original=proto.transaction
  const modes=[]
  proto.transaction=function(...args){ modes.push(args[1]); return original.apply(this,args) }
  try {
    equal((await port.inspect('B')).target.state,'retired','A37')
    equal((await port.inspect('unknown')).target.state,'missing','A38')
    equal(await api.localCreation(n).inspect('B'),{active:'A',record:null,retired:true},'A61')
  } finally { proto.transaction=original }
  equal(modes,['readonly','readonly','readonly'],'A39')
  equal(await raw(n),expected,'A62')
}

async function invalid(n,op) {
  const r=await setup(n,op!=='move'), c=cmd(op)
  for(const id of ['','  ',null,5]) await reject(n,{...c,id},'INVALID_DATA')
  for(const revision of [0,-1,1.1,NaN,Infinity,'1',2**53])
    await reject(n,{...c,revision},'INVALID_DATA')
  for(const active of [undefined,{}, {...ref,revision:0},{...ref,id:' '}])
    await reject(n,{...c,active},'INVALID_DATA')
  await reject(n,{...c,operation:'bad'},'INVALID_DATA')
  await reject(n,{...c,active:null},'INVALID_STATE')
  await reject(n,{...c,active:{id:'C',revision:1}},'INVALID_STATE')
  await reject(n,{...c,active:{...ref,revision:2}},'REVISION_CONFLICT')
  await reject(n,{...c,id:'absent'},'NOT_FOUND')
  await r.setActiveCharacterId(null)
  await reject(n,c,'INVALID_STATE')
  await r.setActiveCharacterId('A')
  const old=await r.getById('B')
  await raw(n,s=>s.put({...old,revision:old.revision+1}))
  await reject(n,c,'REVISION_CONFLICT')
  await raw(n,s=>s.put({...old,revision:Number.MAX_SAFE_INTEGER}))
  if(op!=='delete') await reject(n,{...c,revision:Number.MAX_SAFE_INTEGER},'INVALID_DATA')
}

async function corrupt(n,kind) {
  const r=await setup(n), port=api.localTrash(n)
  const a=await r.getById('A')
  const edits={
    missing:c=>c.delete('A'),
    trash:c=>c.put({...a,deletedAt:a.createdAt}),
    selection:(_,s)=>s.put(false,choice),
    target:c=>c.put({character:{id:'B'}}),
    source:c=>c.put({character:{id:'A'}}),
    third:c=>c.put({character:{id:'C'}}),
    'invalid-mark':(_,s)=>s.put(false,key),
    collision:(_,s)=>s.put(true,key),
    retiredSource:(_,s)=>s.put(true,['retiredCharacterId','A']),
  }
  await raw(n,edits[kind])
  if(kind==='third') {
    await failure(r.list(),'INVALID_DATA')
    return failure(r.list('trash'),'INVALID_DATA')
  }
  const badOrigin=['missing','trash','retiredSource'].includes(kind)
  await reject(n,cmd('move'),badOrigin?'INVALID_STATE':'INVALID_DATA')
  if(badOrigin) equal((await port.inspect('B')).active,{id:'A',record:null},kind)
  else if(['collision','invalid-mark'].includes(kind)) equal((await port.inspect('B')).target.state,kind,kind)
  else await failure(port.inspect('B'),'INVALID_DATA')
}

async function faults(n,kind) {
  const remove=kind==='mark'||kind==='physical'
  const r=await setup(n,remove), port=api.localTrash(n)
  const command=remove?cmd('delete'):cmd('move','A')
  const proto=IDBObjectStore.prototype
  const method=kind==='mark'?'add':kind==='quota'?'put':'delete'
  const original=proto[method]
  let hit=false, completed=false
  const before=await raw(n)
  proto[method]=function(...args){
    hit=true
    if(kind==='quota') throw new DOMException('simulada','QuotaExceededError')
    const req=original.apply(this,args)
    if(kind==='complete'){
      const tx=this.transaction, complete=tx.oncomplete
      tx.oncomplete=function(event){
        completed=event.type==='complete' && event.isTrusted
        complete.call(this,event)
      }
    }
    else req.addEventListener('success',()=>this.transaction.abort())
    return req
  }
  let result
  try { result=await port.commit(command) } finally { proto[method]=original }
  check(hit,kind)
  if(kind==='complete'){
    equal([completed,result.status],[true,'confirmed'],'A63 '+JSON.stringify(result))
    const open=IDBFactory.prototype.open
    IDBFactory.prototype.open=()=>{throw Error('apertura simulada')}
    try {
      await failure(port.inspect('A'),'STORAGE_ERROR')
      const failed=await port.commit(cmd('restore','A',null))
      equal([failed.status,failed.error.code],['rejected','STORAGE_ERROR'],'A54')
    } finally { IDBFactory.prototype.open=open }
    equal(await r.getById('A'),result.record,'confirmación conservada')
    equal(await r.getActiveCharacterId(),null,'sin selección')
  } else {
    equal([result.status,result.error.code],['aborted','STORAGE_ERROR'],kind)
    if(kind==='quota') equal(result.error.cause.name,'QuotaExceededError',kind)
    equal(await raw(n),before,'rollback '+kind)
  }
}

async function race(n,left,right,expected) {
  const trash=[left,right].some(op=>op==='restore'||op==='delete')
  await setup(n,trash)
  const before=await raw(n)
  // Lanzar la segunda llamada al abrir la primera transacción, sin esperar su resultado.
  const proto=IDBDatabase.prototype, original=proto.transaction
  let second
  proto.transaction=function(...args){
    const tx=original.apply(this,args)
    proto.transaction=original
    second=act(n,right)
    return tx
  }
  const first=await act(n,left)
  equal([first,await second],expected,n)
  const after=await raw(n)
  const winning=[left,right].filter((_,i)=>expected[i]==='ok')
  for(const op of winning) {
    const id=op==='source'?'A':op==='other'?'C':'B'
    const old=before[4].find(x=>x.character.id===id)
    const actual=after[4].find(x=>x.character.id===id)
    if(op==='select'||op==='switch') before[6][before[5].indexOf(choice)]=op==='select'?'B':'C'
    else if(op==='delete'){
      before[4]=before[4].filter(x=>x!==old)
      before[5].push(key)
      before[6].push(true)
    } else {
      old.revision++
      old.updatedAt=actual.updatedAt
      if(op==='save'||op==='source') old.character.money=8
      else old.deletedAt=op==='restore'?null:actual.updatedAt
    }
  }
  equal(after,before,n+' persistencia')
}

test('F03-T06.A · IndexedDB real',{timeout:150000},async t=>{
  const url=await origin(t)
  await session(profile(t),async tab=>{
    const a=await tab(url), b=await tab(url)
    for(const page of [a,b]) await page('('+install+')('+JSON.stringify(character('A'))+')')
    const run=(label,fn,...args)=>t.test(label,()=>a('('+fn+')(...'+JSON.stringify(args)+')'))
    await run('A01-04 A07-11 A13-14 A40 A58 A59',cycle,'active',true,false)
    await run('A05 A12 A59 único',cycle,'only',true,true)
    await run('A06 A12 sin selección',cycle,'empty',false,false)
    await run('A15-17 A37-39 A55-57 A60-62 OBS-C3-01',removal)
    await run('A56 no inicializar ni migrar durante la comprobación',async()=>{
      const port=api.localTrash('fresh')
      await failure(port.inspect('A'),'STORAGE_ERROR')
      equal((await port.commit(cmd('move'))).status,'rejected','sin base')
      equal(await api.loadSession(undefined,'fresh'),'new','instalación preservada')
    })
    await run('A54 bloqueo real de apertura',async()=>{
      const db=await new Promise((resolve,reject)=>{
        const req=indexedDB.open('locked',1)
        req.onerror=()=>reject(req.error)
        req.onsuccess=()=>resolve(req.result)
      })
      try {
        const result=await api.localTrash('locked').commit(cmd('move'))
        equal([result.status,result.error.code],['rejected','STORAGE_ERROR'],'bloqueada')
        check(result.error.cause.message.includes('bloqueada'),'onblocked')
      } finally { db.close() }
    })
    await run('A58 reloj adelantado y atrasado',async()=>{
      const r=await setup('clock',true)
      const native=Date
      try {
        for(const year of [2099,1970]){
          window.Date=class extends native {
            constructor(...args){ super(...(args.length?args:[native.UTC(year,0,1)])) }
          }
          equal((await r.list('trash')).length,1,'sin purga')
          const port=api.localTrash('clock')
          const revision=year===2099?2:4
          const restored=await port.commit({...cmd('restore'),revision})
          equal(restored.record.revision,revision+1,'restauración')
          const moved=await port.commit({...cmd('move'),revision:revision+1})
          equal(moved.record.revision,revision+2,'envío')
          check(moved.record.deletedAt.startsWith(String(year)),'reloj')
        }
      } finally { window.Date=native }
    })
    await run('A18-20 estados',async()=>{
      await setup('states',true)
      for(const op of ['restore','delete']) await reject('states',{...cmd(op,'C'),revision:1},'INVALID_STATE')
      await reject('states',{...cmd('move'),revision:2},'INVALID_STATE')
    })
    for(const op of ['move','restore','delete'])
      await run('A21-26 A29-32 A64 '+op,invalid,'invalid'+op,op)
    for(const kind of ['missing','trash','selection','target','source','third','invalid-mark','collision','retiredSource'])
      await run('A27-28 A33-36 A64 '+kind,corrupt,'bad'+kind,kind)
    for(const kind of ['selection','mark','physical','quota','complete'])
      await run('A50-54 A63-64 '+kind,faults,'fault'+kind,kind)
    const conflict='REVISION_CONFLICT', state='INVALID_STATE'
    for(const [label,x,y,xy,yx] of [
      ['A41','move','move',conflict],['A42','restore','restore',conflict],
      ['A43','delete','delete','NOT_FOUND'],['A44','restore','delete',conflict,'NOT_FOUND'],
      ['A45','save','move',conflict,conflict],['A46','select','move',state,state],
      ['A47','switch','restore',state,'ok'],['A48','switch','delete',state,'ok'],
      ['A49','source','move',conflict,'ok'],['compatibles','move','other','ok','ok'],
    ]) {
      for(const [left,right,error] of [[x,y,xy],[y,x,yx]]) if(error) {
        const name=[label,left,right].join(' ')
        await run(name,race,name,left,right,['ok',error])
      }
    }
    for(const [op,code] of [['save','REVISION_CONFLICT'],['source','REVISION_CONFLICT'],
      ['switch','INVALID_STATE'],['move','REVISION_CONFLICT']]){
      await t.test('A23 A29 A30 A41 · cambio externo '+op,async()=>{
        const n=JSON.stringify('external'+op)
        await a('setup('+n+').then(()=>api.localTrash('+n+').inspect("B"))')
        assert.equal(await b('act('+n+',"'+op+'")'),'ok')
        await a('reject('+n+',cmd("move"),"'+code+'")')
      })
    }
    await run('A51 fallo al crear marca y A28 selección en papelera',async()=>{
      const n='markError',r=await setup(n,true)
      const proto=IDBObjectStore.prototype, add=proto.add
      proto.add=function(){throw new DOMException('simulado','QuotaExceededError')}
      try { await reject(n,cmd('delete'),'STORAGE_ERROR','aborted') }
      finally { proto.add=add }
      await raw(n,(_,s)=>s.put('B',choice))
      await reject(n,cmd('delete'),'INVALID_STATE')
      equal((await r.getById('B')).revision,2,'intacto')
    })
    await t.test('A43 · dos pestañas',async()=>{
      await a('setup("tabs",true).then(()=>true)')
      const results=await Promise.all([a,b].map(p=>p('act("tabs","delete")')))
      assert.deepEqual(results.sort(),['NOT_FOUND','ok'])
      assert.deepEqual(await b('api.localTrash("tabs").inspect("B").then(x=>[x.target.state,x.active.id])'),['retired','A'])
      assert.equal(await a('raw("tabs").then(x=>x[5].filter(Array.isArray).length)'),1)
    })
  })
})
