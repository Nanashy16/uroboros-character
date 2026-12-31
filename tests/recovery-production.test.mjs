import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {build,preview} from 'vite'
import {profile,session} from './helpers/chrome.mjs'
import {sizes,wait,visible,click,key,shot,size,seed,raw,add,geometry,contrast} from './helpers/trash-ui.mjs'
import {deserialize} from '../src/application/exchange/codec.ts'

const phone=[390,844], tablet=[768,1024], desktop=[1366,768]
const focus=(p,q)=>wait(p,'document.activeElement.matches('+JSON.stringify(q)+')')
const text=(p,str)=>wait(p,'document.body.innerText.includes('+JSON.stringify(str)+')')
const review='[data-review]', orphan='[data-orphan]', remove='[data-remove-selection]'
const enter=p=>key(p,'Enter',13)
const escape=p=>key(p,'Escape',27)
async function app(t,plugins=[]){
  const outDir=profile(t)
  await build({plugins,build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  return new URL(server.resolvedUrls.local[0]).origin
}

test('T08.D · 023–027 030 057–063 · rescate sin listado, teclado y descarga sin red',async t=>{
  const url=await app(t), folder=profile(t)
  await session(profile(t),async(tab,send)=>{
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:folder})
    const p=await tab(url)
    await visible(p,'[data-empty]')
    await shot(p,'01-bienvenida',phone)
    const a=await seed(p)
    await add(p,a,[['zz-gemela',a.character.identity.name],['baja','Papelera',a.updatedAt]])
    const before=await raw(p,'c.put({character:{id:"rota"}})')
    await click(p,'.selector-trigger')
    await text(p,'datos dañados')
    await shot(p,'02-listado',desktop)
    await click(p,'[data-files]')
    await visible(p,'[data-import]')
    await shot(p,'03-archivos',tablet)
    await p.command('Network.enable',{})
    await p.command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await click(p,review)
    await visible(p,'[data-preview]')
    await escape(p)
    await focus(p,review)
    await click(p,'[data-back]')
    await text(p,'datos dañados')
    await click(p,review,true)
    await visible(p,'[data-preview]')
    await focus(p,'#review-title')
    const ax=(await p.command('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored)
    assert.equal(ax.filter(n=>n.role.value==='dialog'&&n.name.value==='Datos locales').length,1)
    assert.ok(ax.some(n=>n.role.value==='alert'))
    assert.equal(ax.filter(n=>n.role.value==='button'&&n.name.value.includes(a.character.identity.name)).length,2)
    for(const dims of [desktop,tablet,phone])await shot(p,'04-diagnostico',dims)
    await click(p,'summary')
    await evidence(p,'ayuda desplegada',['status','alert'])
    await click(p,'summary')
    for(const zoom of [100,200]){
      await p('document.documentElement.style.fontSize="'+zoom+'%"')
      for(const dims of [...sizes,...sizes.slice(0,4).map(([w,h])=>[h,w])]){
        await size(p,dims)
        await geometry(p)
        await focus(p,'#review-title')
      }
    }
    await p('document.documentElement.style.fontSize=""')
    await size(p,phone)
    await key(p,'Tab',9)
    await focus(p,'[data-preview]')
    await contrast(p)
    await key(p,'Tab',9)
    await focus(p,'[data-preview]+[data-preview]')
    await key(p,'Tab',9,8)
    await focus(p,'[data-preview]')
    await key(p,'Tab',9)
    await enter(p)
    await focus(p,'[data-safe]')
    await shot(p,'05-vista',phone)
    await evidence(p,'vista previa')
    await contrast(p)
    await click(p,'[data-save-copy]',true)
    await visible(p,'[data-rescue]')
    await evidence(p,'preparada')
    await p('window.dispatchEvent(new Event("pagehide"));window.dispatchEvent(new Event("pageshow"))')
    await text(p,'caducado')
    await evidence(p,'caducada',['alert'])
    assert.deepEqual(readdirSync(folder),[])
    await click(p,'.recovery button')
    await click(p,'[data-preview]+[data-preview]')
    await click(p,'[data-save-copy]')
    for(let i=1;i<=2;i++){
      await visible(p,'[data-rescue]')
      await p('document.querySelector("[data-rescue]").focus()')
      await enter(p)
      await text(p,'Descarga solicitada')
      for(let j=0;j<300&&readdirSync(folder).filter(n=>n.endsWith('.json')).length<i;j++)await delay(25)
      assert.equal(readdirSync(folder).length,i)
    }
    await shot(p,'06-descarga',tablet)
    await evidence(p,'solicitada',['status'])
    for(const file of readdirSync(folder))
      assert.deepEqual(deserialize(readFileSync(join(folder,file))).document.records,[before.rows.find(r=>r.character.id==='zz-gemela')])
    assert.deepEqual(await raw(p),before)
  })
})

test('T08.D · cancelación, carrera real, recibo con lista fallida y reinicio',async t=>{
  const url=await app(t),dir=profile(t)
  let final
  await session(dir,async tab=>{
    const other=await tab(url),a=await seed(other)
    const before=await raw(other,'s.put("ausente","activeCharacterId")')
    const p=await tab(url)
    await click(p,review)
    await click(p,orphan)
    await focus(p,'[data-safe]')
    await contrast(p)
    await shot(p,'07-confirmacion',phone)
    await evidence(p,'confirmación')
    await key(p,'Tab',9,8)
    await focus(p,remove)
    await key(p,'Tab',9)
    await focus(p,'[data-safe]')
    await escape(p)
    await visible(p,orphan)
    assert.deepEqual(await raw(p),before)
    await click(p,orphan)
    await visible(p,remove)
    const changed=await raw(other,'s.put('+JSON.stringify(a.character.id)+',"activeCharacterId")')
    await click(p,remove,true)
    await text(p,'otra pestaña')
    await shot(p,'08-cambio',tablet)
    await evidence(p,'carrera',['alert'])
    assert.deepEqual(await raw(p),changed)
    await raw(other,'s.put("ausente","activeCharacterId")')
    await click(p,'.recovery button')
    await click(p,orphan)
    await visible(p,remove)
    await p(`window.cursor=IDBObjectStore.prototype.openCursor
      IDBObjectStore.prototype.openCursor=function(...args){
        if(this.transaction.objectStoreNames.length===1)throw Error('test')
        return cursor.apply(this,args)
      };true`)
    await click(p,remove,true)
    await visible(p,'[data-update]')
    await shot(p,'09-lista-pendiente',phone)
    await evidence(p,'fallo de lista',['status','alert'])
    final=await raw(p)
    assert.deepEqual(final,{...before,active:null,keys:before.keys.filter(k=>k!=='activeCharacterId')})
    await p(`IDBObjectStore.prototype.openCursor=function(...args){
      IDBObjectStore.prototype.openCursor=cursor
      const done=this.transaction.oncomplete
      this.transaction.oncomplete=()=>{window.finishList=()=>done()}
      return cursor.apply(this,args)
    };true`)
    await click(p,'[data-update]')
    await wait(p,'!!window.finishList')
    await evidence(p,'actualizando',['status'])
    await p('finishList()')
    await text(p,'Ir a Personajes')
    await shot(p,'10-confirmada',desktop)
    await evidence(p,'éxito',['status'])
    await escape(p)
    await visible(p,'[data-open]')
    await focus(p,review)
    assert.deepEqual(await raw(p),final)
  })
  await session(dir,async tab=>{
    const p=await tab(url)
    await visible(p,'[data-open]')
    assert.deepEqual(await raw(p),final)
  })
})

test('T08.D · respuesta perdida tras complete, consultar sin reenviar',async t=>{
  const url=await app(t,[{name:'perder-respuesta',enforce:'pre',transform(code,id){
    if(id.endsWith('/app/RecoveryPanel.tsx'))return code.replace('session.correction(port, guard)',
      'session.correction({...port,async clearOrphan(...args){window.writes++;await port.clearOrphan(...args);throw Error()}},guard)')
  }}])
  await session(profile(t),async tab=>{
    const a=await tab(url)
    await seed(a)
    await raw(a,'s.put("ausente","activeCharacterId")')
    const p=await tab(url)
    await p('window.writes=0')
    await click(p,review)
    await click(p,orphan)
    await click(p,remove,true)
    await text(p,'Comprobar estado')
    await shot(p,'11-incierta',phone)
    await evidence(p,'incierta',['alert'])
    const done=await raw(p)
    assert.equal(done.active,null)
    await click(p,'.recovery button')
    await text(p,'Estado consultado')
    await evidence(p,'consulta',['status','alert'])
    assert.equal(await p('writes'),1)
    assert.deepEqual(await raw(p),done)
  })
})

test('T08.D · 015 059 · edición sin red, suspensión, cierre forzado y reapertura',async t=>{
  const url=await app(t), dir=profile(t)
  let saved
  await assert.rejects(session(dir,async(tab,send,terminate)=>{
    const p=await tab(url)
    await seed(p)
    await p.command('Network.enable',{})
    await p.command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await click(p,'.resource-controls button')
    await text(p,'Cambios pendientes')
    await p('window.dispatchEvent(new Event("pagehide"))')
    await text(p,'Guardado')
    await p('window.dispatchEvent(new Event("pageshow"))')
    saved=await raw(p)
    assert.equal(saved.rows[0].revision,2)
    // Detener los temporizadores de autoguardado para fijar el corte antes del envío.
    await p('const later=window.setTimeout;window.setTimeout=(fn,ms,...args)=>[500,2000].includes(ms)?0:later(fn,ms,...args);true')
    await click(p,'.resource-controls button')
    await text(p,'Cambios pendientes')
    await shot(p,'12-pendientes',desktop)
    assert.deepEqual(await raw(p),saved)
    await terminate()
  }),/Chrome terminó: null/)
  await session(dir,async tab=>{
    const p=await tab(url)
    await visible(p,'.selector-trigger')
    await click(p,'.selector-trigger')
    await click(p,review)
    await visible(p,'[data-preview]')
    await text(p,'Revisión 2')
    await shot(p,'13-reinicio',tablet)
    assert.deepEqual(await raw(p),saved)
  })
})

test('T08.D · fallo de carga, selección ilegible y salida durante una lectura',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const a=await tab(url)
    await seed(a)
    const before=await raw(a,'s.put(42,"activeCharacterId")')
    const p=await tab(url)
    await visible(p,review)
    await shot(p,'14-error-sesion',phone)
    await click(p,review)
    await text(p,'Hay datos que no podemos leer')
    assert.equal(await p('!!document.querySelector("[data-preview],[data-orphan],[data-empty]")'),false)
    await escape(p)
    await focus(p,review)
    await p(`window.hold=true
      const req=indexedDB.open('uroboros-character')
      req.onsuccess=()=>{
        const tx=req.result.transaction('settings','readwrite')
        const loop=()=>{if(hold)tx.objectStore('settings').get('firstInstall').onsuccess=loop}
        loop()
        tx.oncomplete=()=>{req.result.close();window.done=true}
      };true`)
    await click(p,review)
    await text(p,'Revisando este navegador')
    await shot(p,'15-revisando',phone)
    await evidence(p,'lectura',['status'])
    await click(p,'[data-review-back]')
    await p('window.hold=false')
    await wait(p,'window.done')
    await focus(p,review)
    assert.deepEqual(await raw(p),before)
    assert.equal(await p('!!document.querySelector(".recovery")'),false)
  })
})

test('T08.D · perfil vacío, borrador protegido, texto largo y acceso táctil',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await click(p,'[data-empty]')
    await click(p,review)
    await text(p,'Sin la ficha ni otra copia')
    await shot(p,'16-sin-copias',phone)
    await evidence(p,'sin fichas',['status'])
    assert.equal((await raw(p)).rows.length,0)
    await escape(p)
    const {records:[sample]}=deserialize(readFileSync('tests/fixtures/exchange/full.json')).document
    await add(p,sample,[['larga','N'.repeat(100)]])
    const before=await raw(p)
    const {productionKey}=await import('../src/application/creation/coordinator.ts')
    await p('sessionStorage.setItem('+JSON.stringify(productionKey)+',"ilegible")')
    await click(p,review)
    await text(p,'No podemos abrir el borrador')
    assert.equal(await p('!!document.querySelector("[data-preview]")'),false)
    assert.equal(await p('sessionStorage.getItem('+JSON.stringify(productionKey)+')'),'ilegible')
    await shot(p,'17-borrador',phone)
    await evidence(p,'borrador',['status','alert'])
    const source=await tab(url)
    await visible(source,review)
    await size(source,phone)
    await source.command('Emulation.setTouchEmulationEnabled',{enabled:true})
    const points=await source(`(()=>{
      const b=document.querySelector('[data-review]')
      b.scrollIntoView({block:'center'})
      const {x,y,width,height}=b.getBoundingClientRect()
      return [{x:x+width/2,y:y+height/2}]
    })()`)
    for(let i=0;i<2;i++){
      await source.command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
      await source.command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    await visible(source,'[data-preview]')
    await source('document.documentElement.style.fontSize="200%"')
    await size(source,sizes[0])
    await geometry(source)
    await shot(source,'18-ampliacion',tablet)
    assert.deepEqual(await raw(source),before)
  })
})

async function press(p,selector){
  await visible(p,selector)
  await p('document.querySelector('+JSON.stringify(selector)+').focus()')
  await enter(p)
}

for(const scenario of ['doble Escape','cierre nativo','reanudación','respuesta perdida','salida incierta','fallo de relectura']){
  test('AUD-D-'+(scenario==='doble Escape'||scenario==='cierre nativo'?'01':'02')+' · '+scenario,async t=>{
    const url=await app(t)
    await session(profile(t),async tab=>{
      const a=await tab(url)
      await seed(a)
      const before=await raw(a,'s.put("ausente","activeCharacterId")')
      const p=await tab(url)
      await press(p,review)
      await press(p,orphan)
      await focus(p,'[data-safe]')
      // Se retiene la notificación de complete, nunca la escritura.
      await p(`window.deletes=0
        const drop=IDBObjectStore.prototype.delete
        IDBObjectStore.prototype.delete=function(...args){
          window.deletes++
          const tx=this.transaction, done=tx.oncomplete
          tx.oncomplete=()=>{window.release=lost=>lost?tx.onabort():done()}
          return drop.apply(this,args)
        };true`)
      await p(`window.changes=[]
        const panel=document.querySelector('.recovery')
        new MutationObserver(()=>{
          const current=Array.from(panel.querySelectorAll('[role=status],[role=alert]'),n=>n.textContent)
          for(const message of current)changes.push(message)
        }).observe(panel,{childList:true,subtree:true,characterData:true});true`)
      await press(p,remove)
      await wait(p,'!!window.release')
      if(scenario==='doble Escape')await evidence(p,'envío',['status'])
      const saved=await raw(p)
      assert.deepEqual(saved,{...before,active:null,keys:before.keys.filter(k=>k!=='activeCharacterId')})
      if(scenario==='doble Escape'){
        await escape(p)
        await escape(p)
        await size(p,phone)
        assert.equal(await p('document.querySelector("dialog").open'),true)
        await shot(p,'D01-envio',phone)
      }
      if(scenario==='cierre nativo'){
        await p('document.querySelector("dialog").close()')
        await visible(p,'dialog[open]')
      }
      if(scenario==='reanudación')await p('window.dispatchEvent(new Event("pageshow"))')
      const retry=scenario==='fallo de relectura'
      if(retry)await p(`window.getSetting=IDBObjectStore.prototype.get
        IDBObjectStore.prototype.get=function(...args){
          if(this.name==='settings')throw Error('lectura interrumpida')
          return getSetting.apply(this,args)
        };true`)
      const lost=retry||scenario==='respuesta perdida'||scenario==='salida incierta'
      await p('release('+lost+')')
      if(lost){
        await text(p,'Comprobar estado')
        if(scenario==='respuesta perdida')await shot(p,'D02-incierta',phone)
        if(retry){
          await click(p,'.recovery button')
          await text(p,'Comprobar estado')
          assert.equal(await p('!!document.querySelector("[data-preview],[data-orphan]")'),false)
          await p('IDBObjectStore.prototype.get=getSetting;true')
        }
        if(scenario==='respuesta perdida'||retry){
          await click(p,'.recovery button')
          await text(p,'Estado consultado')
          if(!retry)await shot(p,'D02-consulta',tablet)
          await click(p,'.recovery button')
          await click(p,'[data-preview]')
          await visible(p,'[data-save-copy]')
          await escape(p)
          await visible(p,'[data-preview]')
        }
      }else{
        await text(p,'Selección quitada')
        if(scenario==='reanudación')await click(p,'[data-update]')
        await text(p,'Ir a Personajes')
      }
      const events=await p('changes')
      for(const part of ['Comprobando y quitando',lost?'No sabemos si cambió':scenario==='reanudación'?'El cambio se guardó':'Selección quitada'])
        assert.equal(events.filter(m=>m.startsWith(part)).length,retry&&part.startsWith('No sabemos')?2:1,events.join(' / '))
      await focus(p,'#review-title')
      await escape(p)
      await visible(p,'[data-open]')
      await focus(p,review)
      assert.equal(await p('document.querySelector("h1").textContent'),'Sin personaje seleccionado')
      await press(p,review)
      await press(p,'[data-preview]')
      await focus(p,'[data-safe]')
      if(scenario==='reanudación')await shot(p,'D02-rescate',desktop)
      assert.equal(await p('deletes'),1)
      assert.deepEqual(await raw(p),saved)
    })
  })
}

// CA08-061–063. Chrome expone roles y regiones vivas. El habla requiere
// comprobación aparte. Conservar el foco durante la rotación de cada estado.
async function evidence(p,label,roles=[]){
  const tree=(await p.command('Accessibility.getFullAXTree')).nodes.filter(n=>!n.ignored)
  const dialogs=tree.filter(n=>n.role.value==='dialog')
  assert.equal(dialogs.length,1,label)
  assert.ok(dialogs[0].name.value,label)
  const live=tree.filter(n=>['status','alert'].includes(n.role.value))
  assert.deepEqual(live.map(n=>n.role.value).sort(),[...roles].sort(),label)
  for(const n of live)assert.equal(n.properties.find(x=>x.name==='live')?.value.value,
    n.role.value==='status'?'polite':'assertive',label)
  for(const n of tree.filter(n=>['button','DisclosureTriangle'].includes(n.role.value)))assert.ok(n.name.value,label)
  const original=await p(`(()=>{
    const root=document.querySelector('.recovery')
    window.initialFocus=document.activeElement
    if(!root.contains(initialFocus))throw Error('Foco fuera del diálogo')
    return [innerWidth,innerHeight]
  })()`)
  await key(p,'Tab',9)
  await p('initialFocus.focus()')
  const ratios=await contrast(p,true)
  if(process.env.URO_RATIOS)console.log(label,JSON.stringify(ratios))
  for(const zoom of [100,200]){
    await p('document.documentElement.style.fontSize="'+zoom+'%"')
    for(const dims of [...sizes,...sizes.slice(0,4).map(([w,h])=>[h,w])]){
      await size(p,dims)
      await geometry(p)
      assert.ok(await p('document.activeElement===initialFocus'),label)
    }
  }
  await p('document.documentElement.style.fontSize="";initialFocus.scrollIntoView({block:"nearest"});true')
  await size(p,original)
}

// El orden esperado es independiente del selector usado por el ciclo del diálogo.
async function keyboardCycle(p,expected){
  await focus(p,'#review-title')
  const controls=await p(`(()=>{
    const dialog=document.querySelector('.recovery:modal')
    window.route=[...dialog.querySelectorAll('*')].filter(n=>
      n.tabIndex>=0 && !n.matches(':disabled') && n.checkVisibility())
    return route.map(n=>[n.matches('[data-preview]')?'Ficha':n.innerText,n.getBoundingClientRect().top])
  })()`)
  assert.deepEqual(controls.map(([label])=>label),expected)
  const tops=controls.map(([,top])=>top)
  assert.deepEqual(tops,[...tops].sort((a,b)=>a-b))
  const indices=expected.map((_,i)=>i)
  const position=()=>p('route.indexOf(document.activeElement)')
  for(const [modifier,order] of [[0,[...indices,0]],[8,[...indices.toReversed(),indices.at(-1)]]]){
    const observed=[]
    for(const i of order){
      await key(p,'Tab',9,modifier)
      observed.push(await position())
      assert.equal(observed.at(-1),i,JSON.stringify({modifier,order,observed}))
    }
  }
  if(expected.includes('¿Falta algún personaje?')){
    const help=expected.indexOf('¿Falta algún personaje?')
    for(let i=expected.length-1;i>help;i--)await key(p,'Tab',9,8)
    assert.equal(await position(),help)
    await enter(p)
    await visible(p,'.recovery details[open]')
    await enter(p)
    assert.equal(await p('document.querySelector(".recovery details").open'),false)
  }
}

for(const [state,count] of [['vacío',0],['borrador',1],['paginación',11],['consulta',2]]){
  test('AUD-D-03 · ciclo de teclado · '+state,async t=>{
    const url=await app(t)
    await session(profile(t),async tab=>{
      let p=await tab(url)
      await click(p,'[data-empty]')
      await visible(p,review)
      const {records:[sample]}=deserialize(readFileSync('tests/fixtures/exchange/full.json')).document
      if(count)await add(p,sample,Array.from({length:count},(_,i)=>['id-'+i,'Gemela']))
      if(state==='borrador'){
        const {productionKey}=await import('../src/application/creation/coordinator.ts')
        await p('sessionStorage.setItem('+JSON.stringify(productionKey)+',"ilegible")')
      }
      if(state==='consulta'){
        await raw(p,'s.put("ausente","activeCharacterId")')
        p=await tab(url)
      }
      await press(p,review)
      await text(p,'Revisar de nuevo')
      const tail=[...(count?['¿Falta algún personaje?']:[]),'Revisar de nuevo','Volver']
      if(state==='consulta'){
        await keyboardCycle(p,['Ficha','Ficha','Quitar selección no válida',...tail])
        await press(p,orphan)
        await p(`const drop=IDBObjectStore.prototype.delete
          IDBObjectStore.prototype.delete=function(...args){
            const tx=this.transaction
            tx.oncomplete=()=>tx.onabort()
            return drop.apply(this,args)
          };true`)
        await press(p,remove)
        await text(p,'Comprobar estado')
        await keyboardCycle(p,['Comprobar estado','Volver'])
        await key(p,'Tab',9)
        await enter(p)
        await text(p,'Estado consultado')
      }
      if(state==='paginación'){
        const rows=Array(5).fill('Ficha')
        for(const [page,labels] of [[0,[...rows,'Siguientes']],[1,[...rows,'Anteriores','Siguientes']],[2,['Ficha','Anteriores']]]){
          await keyboardCycle(p,[...labels,...tail])
          if(page===2)break
          await key(p,'Tab',9,8)
          await enter(p)
          await text(p,'Anteriores')
        }
      }else await keyboardCycle(p,tail)
      await escape(p)
      await focus(p,review)
    })
  })
}
