import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {profile,session} from './helpers/chrome.mjs'
import {wait,visible,click,key,shot,seed,raw,add,size,geometry,contrast} from './helpers/trash-ui.mjs'
const phone=[390,844],desktop=[1366,768]
const open='.selector-trigger',move='[data-move]',confirm='[data-confirm]',view='[data-view]',cancel='[data-cancel]',del='[data-delete]',box='.trash-confirm input'
const focus=p=>p('document.activeElement.dataset.id? (document.activeElement.hasAttribute("data-open")?"O":"M")+document.activeElement.dataset.id:"-"')
const tab=(p,back=false)=>key(p,'Tab',9,back?8:0)
const enter=p=>key(p,'Enter',13),escape=p=>key(p,'Escape',27),space=p=>key(p,' ',32)
const expectFocus=(p,s)=>wait(p,'document.activeElement.matches('+JSON.stringify(s)+')')
const faults={name:'audit',enforce:'pre',transform(code,id){
  if(id.endsWith('/application/trash-coordinator.ts'))
    return code.replace(/async function (prepare|confirm|retryInspection)\([^)]*\) \{/g,
      (s,k)=>s+' window.calls?.push("'+k+'");')
  if(!id.endsWith('/infrastructure/local/character-repository.ts'))return
  return code.replace('export function localTrash(', 'function nativeTrash(')
    .replace("async list(scope = 'active') {","async list(scope = 'active') { if(window.failList) throw {code:'STORAGE_ERROR'};")
    .replace('export function saveSession(', 'function nativeSave(')+`
    export async function saveSession(...args){
      if(window.saving)await window.saving.promise
      return nativeSave(...args)
    }
    export function localTrash(...args){
      const port=nativeTrash(...args)
      return {
        async inspect(id){
          if(window.readGate)await window.readGate.promise
          if(window.failRead)throw Error('lectura')
          return port.inspect(id)
        },
        async commit(c){
          (window.commands??=[]).push(c.id)
          if(window.gate)await window.gate.promise
          const r=await port.commit(c)
          if(window.failAfter) window.failRead=true
          if(window.pauseAfter)await window.pauseAfter.promise
          return r
        }
      }
    }`
}}
const start=async p=>p(`(()=>{
  window.calls=[];window.commands=[];window.writes=0;window.attempts=0
  for(const method of ['put','delete','add']){
    const orig=IDBObjectStore.prototype[method]
    IDBObjectStore.prototype[method]=function(...args){
      window.attempts++
      if(window.fault==='quota'&&method==='put')throw new DOMException('cuota','QuotaExceededError')
      const req=orig.apply(this,args),tx=this.transaction
      if(!tx.counted){
        tx.counted=true
        tx.addEventListener('complete',()=>window.writes++)
      }
      if(window.fault===method)req.addEventListener('success',()=>{window.aborted=true;tx.abort()})
      return req
    }
  }
})()`)
const counts=async(p,sequence,commands,writes)=>{
  assert.deepEqual(await p('[calls,commands,writes]'),[sequence.split(' ').filter(Boolean),commands,writes])
}
const msg=(p,str)=>wait(p,'document.body.innerText.includes('+JSON.stringify(str)+')')
const other=move+'[data-id=B]',restore='[data-restore]',check='[data-check]'
const ax=async p=>(await p.command('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored)
async function pointer(p,s,touch=false,sequence=[1,2]){
  await visible(p,s)
  // Esperar al pintado del diálogo y comprobar el destino antes del primer evento.
  // Los dos clics se emiten en las mismas coordenadas, sin reintentar la acción.
  const pt=await p(`(async()=>{
    const n=document.querySelector('${s}')
    n.scrollIntoView({block:'center',behavior:'instant'})
    let last
    for(let i=0;i<60;i++){
      await new Promise(requestAnimationFrame)
      const b=n.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
      if(last?.x===x && last.y===y && n.contains(document.elementFromPoint(x,y)))return {x,y}
      last={x,y}
    }
    throw Error('Sin destino estable para ${s}')
  })()`)
  if(touch)await p.command('Emulation.setTouchEmulationEnabled',{enabled:true})
  for(const clickCount of sequence){
    if(touch){
      await p.command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pt]})
      await p.command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }else for(const type of ['mousePressed','mouseReleased'])
      await p.command('Input.dispatchMouseEvent',{type,...pt,button:'left',clickCount})
  }
}
async function repeat(p,k,code){
  for(const i of [0,1,2,3])await p.command('Input.dispatchKeyEvent',{
    type:i===3?'keyUp':'keyDown',key:k,code:k===' '?'Space':k,windowsVirtualKeyCode:code,
    autoRepeat:i===1||i===2,...(i!==3?{text:k===' '?' ':'\\r'}:{})})
}
async function intact(p,before,id='B'){
  const after=await raw(p)
  assert.equal(after.active,before.active)
  assert.deepEqual(after.rows.filter(r=>r.character.id!==id),before.rows.filter(r=>r.character.id!==id))
  return after.rows.find(r=>r.character.id===id)
}
test('Auditoría C',{timeout:200000},async t=>{
  const server=await createServer({cacheDir:profile(t),plugins:[faults],server:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url=new URL(server.resolvedUrls.local[0]).origin
  const run=(label,fn)=>t.test(label,async q=>session(profile(q),async browser=>{
    const p=await browser(url)
    const a=await seed(p)
    await fn(p,a,()=>browser(url))
  }))
  for(const dims of [desktop,phone])await run('INC-T06C-01 '+dims,async(p,a)=>{
    await size(p,dims)
    await add(p,a,[['B','Igual'],['C','Igual']])
    await click(p,open)
    await visible(p,move)
    await expectFocus(p,'header button')
    const forward=[],back=[]
    for(let i=0;i<6;i++){await tab(p);forward.push(await focus(p))}
    await tab(p)
    for(let i=0;i<6;i++){await tab(p,true);back.push(await focus(p))}
    const ids=[a.character.id,'B','C']
    const expected=ids.flatMap(id=>['O'+id,'M'+id])

    assert.deepEqual(forward,expected)
    assert.deepEqual(back,expected.reverse())
    await shot(p,'V21-teclado',dims)
    await tab(p)
    await expectFocus(p,move)
    await contrast(p)
    await shot(p,'V22-envio',dims)
    await space(p)
    await expectFocus(p,cancel)
    await shot(p,'V23-temporal',dims)
    await escape(p)
    await expectFocus(p,move)
    await escape(p)
    await expectFocus(p,open)
    await add(p,a,Array.from({length:20},(_,i)=>['x'.repeat(90)+i,'Igual']))
    await click(p,open)
    await wait(p,'document.querySelectorAll("[data-move]").length===23')
    const names=(await ax(p)).filter(n=>n.role.value==='button').map(n=>n.name.value)
    for(const id of ['B','C'])assert.equal(names.filter(n=>n.includes('Igual')&&n.endsWith('ID '+id)).length,2)
    for(let i=0;i<23;i++){
      await tab(p)
      const id=await focus(p)
      await tab(p)
      assert.equal(await focus(p),'M'+id.slice(1))
      assert.ok(await p('document.activeElement.matches("[data-move]:focus-visible")'))
    }
    await tab(p);await expectFocus(p,view)
    await tab(p);await expectFocus(p,'.create-entry')
    await tab(p);await expectFocus(p,'header button')
    await tab(p,true);await expectFocus(p,'.create-entry')
    await geometry(p)
  })
  await run('R01–03 R14 C107 · Enter y cancelación',async(p,a)=>{
    const before=await add(p,a,[['B','Igual']])
    await start(p)
    await click(p,open);await visible(p,move)
    await tab(p);await enter(p);await expectFocus(p,open)
    await click(p,open);await visible(p,move)
    await tab(p);await tab(p)
    await p('window.readGate=Promise.withResolvers();true')
    await enter(p);await msg(p,'comprobando la ficha')
    await enter(p)
    await p('readGate.resolve()')
    await expectFocus(p,move)
    await tab(p);await tab(p);await enter(p)
    await expectFocus(p,cancel);await enter(p)
    await expectFocus(p,other)
    await counts(p,'prepare prepare',[],0)
    assert.deepEqual(await raw(p),before)
  })
  await run('R04–08 R11 R15–16 R20 C111 C113 · irreversible',async(p,a)=>{
    const before=await add(p,a,[['B','Igual',a.createdAt],['C','Igual',a.createdAt]])
    await start(p)
    await click(p,open);await click(p,view)
    await pointer(p,del)
    await expectFocus(p,cancel)
    await tab(p,true);await expectFocus(p,box)
    await enter(p)
    await wait(p,'document.querySelector("[data-confirm]").disabled')
    await contrast(p)
    const checkbox=(await ax(p)).find(n=>n.role.value==='checkbox')
    assert.match(checkbox.name.value,/irreversible/)
    assert.match(checkbox.description.value,/No podrás restaurarlo/)
    await space(p);await enter(p)
    await tab(p);await tab(p);await expectFocus(p,confirm)
    await enter(p);await repeat(p,'Enter',13)
    await expectFocus(p,confirm)
    await contrast(p)
    await shot(p,'V24-definitiva',phone)
    await escape(p);await expectFocus(p,del)
    for(const id of ['C','B','B']){
      await click(p,'[data-id='+id+'] '+del)
      await expectFocus(p,cancel)
      assert.ok(await p('!document.querySelector("input[type=checkbox]").checked'))
      await click(p,box)
      if(id==='B' && await p('calls.length===4'))break
      await escape(p);await expectFocus(p,del)
    }
    await counts(p,'prepare prepare prepare prepare',[],0)
    assert.deepEqual(await raw(p),before)
    await p('document.querySelector("[data-confirm]").focus()')
    await repeat(p,' ',32)
    await msg(p,'se ha eliminado definitivamente')
    await expectFocus(p,'#selector-title')
    assert.ok((await ax(p)).some(n=>n.role.value==='status'))
    assert.equal(await intact(p,before),undefined)
    assert.ok((await raw(p)).keys.some(k=>Array.isArray(k)&&k[1]==='B'))
    await counts(p,'prepare prepare prepare prepare confirm',['B'],1)
  })
  // Forzar la segunda presión tras montar el diálogo, incluso con IndexedDB lento.
  for(const target of [confirm,cancel])await run('INC-T06C-03 '+target,async(p,a)=>{
    await size(p,phone)
    const before=await add(p,a,[['B','Igual'],['C','Igual']])
    await start(p)
    await click(p,open)
    await pointer(p,other,false,[1])
    await expectFocus(p,cancel)
    await p(`(()=>{
      window.events=[]
      for(const type of ['pointerdown','mousedown','focusin','mouseup','click'])
        window.addEventListener(type,e=>events.push([type,e.detail,e.target.hasAttribute('data-confirm')?'confirm':e.target.tagName,
          document.activeElement.matches('[data-cancel]'),e.defaultPrevented]))
      return true
    })()`)
    await pointer(p,target,false,[2])
    const events=await p('events')
    assert.ok(events.some(([type,n])=>type==='mousedown'&&n===2),JSON.stringify(events))
    assert.ok(!events.some(([type,,destination])=>type==='focusin'&&destination==='confirm'),JSON.stringify(events))
    assert.ok(await p('document.activeElement.matches("[data-cancel]")'),JSON.stringify(events))
    await counts(p,'prepare',[],0)
    await tab(p)
    await expectFocus(p,confirm)
    await tab(p,true)
    await expectFocus(p,cancel)
    await escape(p)
    await visible(p,other)
    assert.deepEqual(await intact(p,before),before.rows.find(r=>r.character.id==='B'))
  })
  for(const mode of ['lectura retenida','toque','doble toque'])await run('INC-T06C-03 '+mode,async(p,a)=>{
    await size(p,phone)
    const before=await add(p,a,[['B','Igual'],['C','Igual']])
    await start(p)
    await click(p,open)
    if(mode==='lectura retenida'){
      await p('window.readGate=Promise.withResolvers();true')
      await pointer(p,other,false,[1])
      await msg(p,'comprobando la ficha')
      await pointer(p,'.trash-confirm button',false,[2])
      await counts(p,'prepare',[],0)
      await p('readGate.resolve()')
    }else{
      await p('window.taps=0;document.addEventListener("touchstart",()=>taps++,true);true')
      const taps=mode==='toque'?[1]:[1,2]
      await pointer(p,other,true,taps)
      assert.equal(await p('taps'),taps.length)
    }
    await expectFocus(p,cancel)
    await counts(p,'prepare',[],0)
    await pointer(p,cancel,false,[1])
    await expectFocus(p,other)
    await pointer(p,other,false,[1])
    await expectFocus(p,cancel)
    await escape(p)
    await expectFocus(p,other)
    await counts(p,'prepare prepare',[],0)
    assert.deepEqual(await raw(p),before)
  })
  for(const kind of ['move','restore','touch','independent'])await run('R09–13 R19–20 '+kind,async(p,a)=>{
    await size(p,kind==='touch'?phone:desktop)
    const bin=kind==='restore'
    const before=await add(p,a,[['B','Igual',bin?a.createdAt:null],['C','Igual']])
    await start(p)
    await p('window.gate=Promise.withResolvers();true')
    await click(p,open)
    if(bin){
      await click(p,view)
      await p('window.readGate=Promise.withResolvers();window.trace=[];document.addEventListener("click",e=>trace.push([e.target.innerText,e.detail]),true);true')
      await pointer(p,restore)
      assert.deepEqual(await p('trace[0]'),['Restaurar',1])
      await p('readGate.resolve()')
    }
    else{
      await pointer(p,other)
      await expectFocus(p,cancel)
      if(kind==='independent')await click(p,confirm,true)
      else await pointer(p,confirm,kind==='touch')
    }
    await wait(p,'commands.length===1')
    await enter(p);await space(p)
    await counts(p,'prepare confirm',['B'],0)
    await p('gate.resolve()')
    await msg(p,bin?'vuelve a estar':'se ha enviado')
    await expectFocus(p,bin?'[data-restored=true]':'#selector-title')
    await counts(p,'prepare confirm',['B'],1)
    const row=await intact(p,before)
    assert.equal(row.revision,2)
    assert.equal(row.deletedAt===null,bin)
  })
  await run('CA06-077 · revisión durante guardado',async(p,a,browser)=>{
    await add(p,a,[['B','Otra'],['C','Tercera']])
    const q=await browser()
    await visible(q,open);await p.command('Page.bringToFront')
    await start(p)
    await p(`window.saving=Promise.withResolvers();document.querySelector('[aria-label="Modificar Vida"] button').click();window.dispatchEvent(new Event("pagehide"))`)
    await msg(p,'Guardando')
    await click(p,open);await click(p,other);await msg(p,'comprobando la ficha')
    const before=await raw(q,'c.put('+JSON.stringify({...a,revision:2})+')')
    await p('saving.resolve()')
    await msg(p,'Conflicto de sesión')
    await p('[...document.querySelectorAll("button")].find(b=>b.innerText.includes("Mantener cambios")).click()')
    await msg(p,'Vista local conservada')
    await visible(p,'[aria-label^="Vida: 30 "]')
    await counts(p,'prepare',[],0)
    assert.deepEqual(await raw(p),before)
  })
  for(const id of ['087','090','091','R17'])await run('CA06 '+id+' · respuesta y relectura',async(p,a,browser)=>{
    const before=await add(p,a,[['B','Otra'],['C','Tercera']])
    const q=await browser()
    await visible(q,open);await p.command('Page.bringToFront')
    await start(p)
    await click(p,open);await click(p,other);await visible(p,confirm)
    await p('window.pauseAfter=Promise.withResolvers();true')
    await click(p,confirm)
    await wait(p,'writes===1')
    await counts(p,'prepare confirm',['B'],1)
    assert.equal((await intact(p,before)).revision,2)
    if(id==='087'){
      const old=await raw(q)
      await p.command('Page.reload')
      await visible(p,open)
      await click(p,open);await click(p,view);await visible(p,restore)
      assert.deepEqual(await raw(p),old)
      return
    }
    if(id==='091'){
      await q(`import('/src/infrastructure/local/character-repository.ts').then(api=>api.createIndexedDbCharacterRepository().restore('B',2))`)
    }
    await p('window.failList='+String(id==='090')+';window.failRead='+String(id==='R17')+';pauseAfter.resolve()')
    if(id==='090'){
      await msg(p,'se ha guardado, pero')
      assert.equal(await p('document.querySelectorAll(".selector .outcome").length'),0)
      await p('window.failList=false;[...document.querySelectorAll(".selector button")].find(b=>b.innerText==="Actualizar lista").click()')
      await visible(p,'[data-see]')
      await expectFocus(p,'#selector-title')
    }else if(id==='091'){
      await msg(p,'ha vuelto a cambiar')
      await visible(p,other)
    }else{
      await visible(p,check)
      await p('window.failRead=false;window.readGate=Promise.withResolvers();true')
      await click(p,check,true)
      await msg(p,'Comprobando el estado guardado')
      await escape(p)
      await p('readGate.resolve()')
      await visible(p,'[data-see]')
    }
    await counts(p,'prepare confirm'+(id==='R17'?' retryInspection':''),['B'],1)
    const row=await intact(p,before)
    assert.equal(row.revision,id==='091'?3:2)
    assert.equal(row.deletedAt===null,id==='091')
  })
  await run('R11 R20 · doble clic definitivo tras consentimiento',async(p,a)=>{
    const before=await add(p,a,[['B','Igual',a.createdAt],['C','Igual']])
    await start(p)
    await click(p,open);await click(p,view);await click(p,del);await click(p,box)
    await pointer(p,confirm)
    await msg(p,'se ha eliminado definitivamente')
    await counts(p,'prepare confirm',['B'],1)
    assert.equal(await intact(p,before),undefined)
    await expectFocus(p,'#selector-title')
    await tab(p,true);await expectFocus(p,'.create-entry')
    await tab(p);await expectFocus(p,'header button')
    await tab(p);await expectFocus(p,view)
  })
  const cases=[
    ['067','move','ha cambiado'],['071','move','ya está en la papelera'],
    ['073','delete','vuelve a estar disponible'],['074','delete','identificador está retirado'],
    ['074','restore','identificador está retirado'],['082','collision','incoherente'],
    ['082','false','incoherente'],['083','blocked','almacenamiento local'],
    ['084','move','espacio suficiente'],['084','restore','espacio suficiente'],
    ['085','delete','interrumpió'],['086','active','interrumpió'],
    ['096','move','incrementar'],['096','restore','incrementar']]
  for(const [id,op,message] of cases)await run('CA06-'+id+' '+op+' R18',async(p,a,browser)=>{
    const bin=['restore','delete'].includes(op)
    const b=await add(p,a,[['B','Igual',bin?a.createdAt:null],['C','Igual']])
    const row=b.rows.find(r=>r.character.id==='B')
    if(id==='096')await raw(p,'c.put('+JSON.stringify({...row,revision:Number.MAX_SAFE_INTEGER})+')')
    const q=await browser()
    await visible(q,open)
    await p.command('Page.bringToFront')
    await click(p,open);await visible(p,bin?move:other)
    if(bin){await click(p,view);await visible(p,restore)}
    const submit=op!=='restore' && !['082','083','096'].includes(id)
    await start(p)
    if(submit){
      await click(p,op==='delete'?del:op==='active'?move:other)
      await visible(p,confirm)
      if(op==='delete')await click(p,box)
    }
    if(id==='067'){
      await msg(p,'ID · B')
      await raw(q,'c.put('+JSON.stringify({...row,revision:2,updatedAt:'2000-01-01T00:00:00.000Z',createdAt:'1999-01-01T00:00:00.000Z'})+')')
    }
    if(['071','073','074'].includes(id)){
      const operation=id==='071'?'move':id==='073'?'restore':'delete'
      assert.equal(await q(`import('/src/infrastructure/local/character-repository.ts').then(async api=>
        (await api.localTrash().commit({operation:'${operation}',id:'B',revision:1,active:{id:'${a.character.id}',revision:1}})).status)`),'confirmed')
    }
    if(id==='082')await raw(q,'s.put('+String(op==='collision')+',["retiredCharacterId","B"])')
    if(id==='083')await p('window.original=indexedDB.open;indexedDB.open=()=>{throw Error("bloqueo")};true')
    if(id==='084')await p('window.fault="quota"')
    if(id==='085')await p('window.fault="add"')
    if(id==='086')await p('window.fault="delete"')
    const before=await raw(q)
    await click(p,submit?confirm:op==='restore'?restore:other)
    await msg(p,message)
    await visible(p,'.selector [role=alert]')
    assert.ok((await ax(p)).some(n=>n.role.value==='alert'))
    assert.deepEqual(await raw(q),before)
    assert.equal(before.active,a.character.id)
    assert.deepEqual(before.rows.find(r=>r.character.id==='C'),b.rows.find(r=>r.character.id==='C'))
    const commit=['084','085','086'].includes(id)
    // Restaurar confirma internamente sin un diálogo adicional.
    await counts(p,submit||commit?'prepare confirm':'prepare',commit?[op==='active'?a.character.id:'B']:[],0)
    if(['085','086'].includes(id))assert.equal(await p('window.aborted'),true)
    if(id==='083'){
      await p('indexedDB.open=original;true')
      await p('[...document.querySelectorAll(".selector button")].find(n=>n.innerText==="Actualizar").click()')
      await visible(p,other)
      await expectFocus(p,'#selector-title')
      await shot(p,'V26-relectura',desktop)
    }
    if(id==='067'){
      await visible(p,other)
      assert.deepEqual(await p('[...document.querySelectorAll("[data-move]")].slice(1).map(n=>n.dataset.id)'),['C','B'])
      await shot(p,'V25-conflicto',phone)
    }
    if(id==='082')assert.equal(await q(`new Promise(resolve=>{
      const req=indexedDB.open('uroboros-character')
      req.onsuccess=()=>{
        const db=req.result,r=db.transaction('settings').objectStore('settings').get(['retiredCharacterId','B'])
        r.onsuccess=()=>{db.close();resolve(r.result)}
      }
    })`),op==='collision')
    await click(p,view);await click(p,view)
    await wait(p,'!document.body.innerText.includes("Consultando fichas")')
    assert.deepEqual(await raw(q),before)
  })
})
