import test from 'node:test'
import assert from 'node:assert/strict'
import { executable, origin, profile, session } from './helpers/chrome.mjs'
import { draft, character } from './helpers/creation-input.mjs'
import { wololo } from '../src/fixtures/wololo.ts'

// Se ejecuta en cada pestaña. Cada lectura abre otra conexión.
async function install(d, input, demo) {
  const api=await import('/src/infrastructure/local/character-repository.ts')
  const {createSession}=await import('/src/application/session.ts')
  const check=(condition,label)=>{if(!condition)throw Error(label)}
  const first={kind:'first'}, empty={kind:'empty'}, selected={kind:'selected',id:'A',revision:1}
  const repo=n=>api.createIndexedDbCharacterRepository(n)
  const load=n=>api.loadSession(undefined,n)
  const create=(n,source,id)=>api.createAndSelectSession(source,{...input,id},n)
  async function attempt(n,source,id){
    try{return (await create(n,source,id)).character.id}
    catch(e){if(!e.code)throw e; return e.code}
  }
  async function raw(n,fn){
    const req=indexedDB.open(n)
    return new Promise((resolve,reject)=>{
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result
        check(db.version===2,'versión')
        const tx=db.transaction(['characters','settings'],'readwrite')
        const result=fn(tx.objectStore('characters'),tx.objectStore('settings'))
        tx.oncomplete=()=>{db.close();resolve(result?.result)}
        tx.onabort=()=>reject(tx.error)
      }
    })
  }
  const mark=n=>raw(n,(_,s)=>s.get('firstInstall'))
  const manager=n=>createSession(()=>load(n),(c,v)=>api.saveSession(c,v,n))
  const seed=n=>api.loadSession(()=>demo,n)
  Object.assign(window,{repo,load,first,empty,selected,create,attempt,raw,mark,check,manager,api,d,input,seed})
}

async function retiredRecovery(){
  const {beginCreation,productionKey}=await import('/src/application/creation/coordinator.ts')
  const {startAttempt}=await import('/src/application/creation/temporary.ts')
  const n='obs-c3-01', r=repo(n)
  await load(n)
  await create(n,first,'A')
  const s=manager(n)
  await s.start()
  const a={...startAttempt('new',selected),uncertain:true}
  const original=JSON.stringify(a)
  sessionStorage.setItem(productionKey,original)
  const c=beginCreation(s,api.localCreation(n),()=>sessionStorage)
  const inspect=async expected=>{
    const observed=await c.inspect(a)
    check(observed===expected,'OBS-C3-01 esperado '+expected+', obtenido '+observed)
    check(sessionStorage.getItem(productionKey)===original && c.id===a.id,'borrador e ID intactos')
  }
  await inspect('absent')
  await r.save({...input,id:a.id},null)
  await inspect('conflict')
  await r.moveToTrash(a.id,1)
  await r.deletePermanently(a.id,2)
  const key=['retiredCharacterId',a.id]
  check(await r.getById(a.id)===null && await raw(n,(_,settings)=>settings.get(key))===true,'retirada real')
  check(await attempt(n,selected,a.id)==='DUPLICATE_ID','protección definitiva')
  await inspect('retired')
  check(await c.reviewAgain(a)===undefined,'no reintentar')
  check(await c.openExisting(a)===false,'no abrir')
  check(await r.getActiveCharacterId()==='A' && (await r.list()).length===1,'selección y registros intactos')
  const cursor=IDBObjectStore.prototype.openCursor
  IDBObjectStore.prototype.openCursor=function(query,...args){
    if(this.name==='settings' && Array.isArray(query) && query[0]==='retiredCharacterId')
      throw new DOMException('lectura interrumpida','UnknownError')
    return cursor.call(this,query,...args)
  }
  try{await inspect('unreadable')}finally{IDBObjectStore.prototype.openCursor=cursor}
  await inspect('retired')
  await raw(n,(_,settings)=>settings.put(false,key))
  await inspect('unreadable')
  sessionStorage.removeItem(productionKey)
}

async function basic(){
  const n='basic', r=repo(n)
  check(await load(n)==='new','instalación')
  const c=structuredClone(input)
  const pending=api.createAndSelectSession(first,c,n)
  c.inventory[0].name='cambiado'
  const a=await pending
  check(a.revision===1&&a.schemaVersion===1&&a.deletedAt===null,'registro')
  check(a.createdAt===a.updatedAt&&new Date(a.createdAt).toISOString()===a.createdAt,'UTC')
  check(JSON.stringify(a.character)===JSON.stringify(input),'aislamiento')
  check(await mark(n)==='done'&&(await r.list()).length===1,'sin demo')
  check((await load(n)).character.id==='A','selección')
  await create(n,selected,'B')
  check((await r.list()).every(x=>x.character.identity.name===input.identity.name),'homónimos')
  check((await r.getById('A')).revision===1,'revisión original')
  await r.setActiveCharacterId(null)
  await create(n,empty,'C')
  check(await r.getActiveCharacterId()==='C','vacío')
  await repo('old').list()
  await create('old',empty,'D')
  check(await mark('old')===undefined,'histórica')
}

async function integrity(){
  const n='integrity',r=repo(n)
  await load(n)
  await create(n,first,'A')
  await r.save({...input,id:'X'},null)
  for(const stage of ['active','trash','retired']){
    check(await attempt(n,selected,'X')==='DUPLICATE_ID',stage)
    if(stage==='active')await r.moveToTrash('X',1)
    if(stage==='trash')await r.deletePermanently('X',2)
  }
  await raw(n,(c,s)=>{
    c.add({character:{id:'bad'}})
    s.add(false,['retiredCharacterId','broken'])
  })
  for(const id of ['broken','bad'])check(await attempt(n,selected,id)==='INVALID_DATA',id)
  await create(n,selected,'B')
  check(await raw(n,(_,s)=>s.get(['retiredCharacterId','X']))===true,'retirada intacta')
  check(await raw(n,(_,s)=>s.get(['retiredCharacterId','broken']))===false,'marca intacta')
  check((await raw(n,c=>c.get('bad'))).revision===undefined,'corrupto intacto')
  check(JSON.stringify((await r.getById('A')).character)===JSON.stringify(input),'A intacto')
}

async function rollback(){
  const proto=IDBObjectStore.prototype
  const add=proto.add,put=proto.put
  for(const stage of ['before','insert','selection','marker','complete']){
    const n='fail-'+stage
    await load(n)
    let completed=false, hit=false
    proto.add=function(...args){
      if(this.name==='characters'){
        // Chrome puede ejecutar microtareas entre oyentes del mismo evento.
        // Observar la entrada al propio manejador de run, sin retrasar la promesa.
        const tx=this.transaction
        const complete=tx.oncomplete
        tx.oncomplete=function(event){
          completed=true
          return complete.call(this,event)
        }
        if(stage==='before'){hit=true; throw Error(stage)}
      }
      const req=add.apply(this,args)
      if(stage==='insert'&&this.name==='characters')req.onsuccess=()=>{hit=true;req.transaction.abort()}
      return req
    }
    proto.put=function(...args){
      if(stage==='marker'&&args[1]==='firstInstall'){hit=true;throw Error(stage)}
      const req=put.apply(this,args)
      if(stage==='selection'&&args[1]==='activeCharacterId')req.onsuccess=()=>{hit=true;req.transaction.abort()}
      return req
    }
    let outcome
    try{outcome=await attempt(n,first,'A')}finally{proto.add=add;proto.put=put}
    if(stage==='complete'){
      check(outcome==='A','resultado de alta '+outcome)
      check(completed,'esperar complete')
      continue
    }
    check(hit&&!completed&&outcome==='STORAGE_ERROR',stage+' aborto')
    check((await repo(n).list()).length===0,'sin registro')
    check(await repo(n).getActiveCharacterId()===null,'sin selección')
    check(await mark(n)==='pending'&&await load(n)==='new','configuración previa')
    await create(n,first,'A')
    check((await load(n)).revision===1,'reintento')
  }
}

async function origins(){
  for(const kind of ['change','revision','trash','deleted','corrupt','orphan','invalid','extra','records']){
    const n='origin-'+kind,r=repo(n)
    await load(n)
    if(['invalid','extra','records'].includes(kind)){
      if(kind==='records')await r.save(input,null)
      else await raw(n,(_,s)=>s.put('?',kind==='extra'?'other':'firstInstall'))
      check(await attempt(n,first,'B')===(kind==='invalid'?'INVALID_DATA':'INVALID_STATE'),kind)
    }else{
      await create(n,first,'A')
      if(kind==='change'){
        await create(n,selected,'C')
        check(await attempt(n,empty,'B')==='INVALID_STATE','vacío obsoleto')
      }
      if(kind==='revision')await r.save(input,1)
      if(kind==='trash'||kind==='deleted')await r.moveToTrash('A',1)
      if(kind==='deleted')await r.deletePermanently('A',2)
      if(kind==='corrupt')await raw(n,(_,s)=>s.put(3,'activeCharacterId'))
      if(kind==='orphan'){
        await raw(n,c=>c.delete('A'))
        const s=manager(n)
        await s.start()
        check(s.snapshot().code==='INVALID_STATE','huérfana')
        check((await s.creator('B',api.localCreation(n))(d)).status==='created','recuperación')
        check(await r.getActiveCharacterId()==='B','recuperada')
        continue
      }
      const code=kind==='revision'?'REVISION_CONFLICT':kind==='corrupt'?'INVALID_DATA':'INVALID_STATE'
      check(await attempt(n,selected,'B')===code,kind)
      if(kind==='change')check(await r.getActiveCharacterId()==='C','selección externa')
    }
    check(await r.getById('B')===null,'B ausente '+kind)
  }
}

async function queue(){
  for(const mode of ['ok','save','create','lost','external']){
    const n='queue-'+mode,r=repo(n)
    await load(n)
    await api.createAndSelectSession(first,{...input,resources:{
      ...input.resources,health:{...input.resources.health,current:30},
    }},n)
    const gate=Promise.withResolvers(),entered=Promise.withResolvers()
    const s=(await import('/src/application/session.ts')).createSession(()=>load(n),async(c,v)=>{
      if(v===2&&mode==='save')throw {code:'STORAGE_ERROR'}
      const result=await api.saveSession(c,v,n)
      if(v===1){entered.resolve();await gate.promise}
      if(v===2&&mode==='external')await r.setActiveCharacterId(null)
      return result
    })
    await s.start()
    const port=api.localCreation(n)
    const confirm=s.creator('B',{...port,async commit(source,c){
      const res=await port.commit(source,c)
      if(mode==='lost')throw Error('respuesta perdida')
      return res
    }})
    s.dispatch({type:'SET_HEALTH',value:25})
    const write=s.flush()
    await entered.promise
    s.dispatch({type:'SET_HEALTH',value:20})
    const pending=confirm(d)
    check(await r.getById('B')===null,'prematuro')
    check((await r.getById('A')).character.resources.health.current===25,'primera escritura')
    const put=IDBObjectStore.prototype.put
    if(mode==='create')IDBObjectStore.prototype.put=function(...args){
      const req=put.apply(this,args)
      if(args[1]==='activeCharacterId')req.onsuccess=()=>req.transaction.abort()
      return req
    }
    gate.resolve()
    let result
    try{await write;result=await pending}finally{IDBObjectStore.prototype.put=put}
    const a=await r.getById('A'),b=await r.getById('B')
    check(a.revision===(mode==='save'?2:3),'revisión final')
    check(a.character.resources.health.current===(mode==='save'?25:20),'PV guardados')
    if(mode==='ok'||mode==='lost'){
      check(b.revision===1&&b.character.resources.health.current===9,'B independiente')
      check(await r.getActiveCharacterId()==='B','B seleccionado')
      if(mode==='lost'){
        check(result.status==='uncertain'&&result.matchingSelection,'lectura tras pérdida')
        check((await confirm(d)).status==='blocked','sin repetición')
        await s.recover()
      }else check(result.status==='created','creado')
      check(s.snapshot().character.id==='B','sesión B')
      await s.select('A',(source,id)=>api.selectSession(source,id,n))
      check(s.snapshot().character.resources.health.current===20,'retorno A')
      check((await r.getById('B')).revision===1,'sin escritura B')
    }else{
      check(result.status===(mode==='save'?'drain':'aborted')&&!b,'sin B')
      check(await r.getActiveCharacterId()===(mode==='external'?null:'A'),'selección tras fallo')
      check(s.snapshot().character.resources.health.current===20,'A recuperable')
    }
  }
}

test('Creación atómica · Chrome e IndexedDB',{timeout:150000},async t=>{
  const bin=executable(), url=await origin(t), dir=profile(t)
  async function open(tab){
    const page=await tab(url)
    await page('('+install+')('+[draft(),character('A'),wololo].map(x=>JSON.stringify(x)).join(',')+')')
    return page
  }
  await session(dir,async tab=>{
    const a=await open(tab),b=await open(tab)
    for(const run of [basic,integrity,rollback,origins,queue,retiredRecovery])
      await t.test(run.name,()=>a('('+run+')()'))
    await t.test('race',async()=>{
      for(const mode of ['same','different','first','demo']){
        const n=JSON.stringify(mode)
        await a('load('+n+')')
        const first=['first','demo'].includes(mode)
        if(!first)await a('create('+n+',first,"A")')
        const source=first?'first':'selected'
        const left='attempt('+n+','+source+',"B")'
        const right=mode==='same'?left:mode==='demo'?'seed('+n+').then(r=>r.character.id)':'attempt('+n+','+source+',"C")'
        const results=await Promise.all([a(left),b(right)])
        const winner=await b('repo('+n+').getActiveCharacterId()')
        assert.ok(results.includes(winner))
        if(mode!=='demo')assert.equal(results.filter(x=>x==='INVALID_STATE').length,1)
        assert.equal(await a('repo('+n+').list().then(l=>l.length)'),first?1:2)
        assert.equal(await b('mark('+n+')'),'done')
      }
      await a('load("optional")')
      assert.equal((await b('seed("optional")')).character.id,wololo.id)
    })
  },bin)
  await session(dir,async tab=>{
    const page=await open(tab)
    assert.equal((await page('load("basic")')).character.id,'C')
    assert.deepEqual((await page('repo("basic").getById("A")')).character,character('A'))
  },bin)
})
