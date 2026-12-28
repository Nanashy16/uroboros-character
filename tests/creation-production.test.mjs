import test from 'node:test'
import assert from 'node:assert/strict'
import {build, preview, createServer} from 'vite'
import {executable, profile, session} from './helpers/chrome.mjs'

const wait = (page, condition) => page(`(async()=>{
  for(let i=0;i<300;i++){
    if(${condition})return true
    await new Promise(resolve=>setTimeout(resolve,30))
  }
  throw Error(document.body.innerText)
})()`)
const read = `new Promise((resolve,reject)=>{
  const req=indexedDB.open('uroboros-character')
  req.onsuccess=()=>{
    const db=req.result
    const tx=db.transaction(['characters','settings'])
    const records=tx.objectStore('characters').getAll()
    const active=tx.objectStore('settings').get('activeCharacterId')
    tx.oncomplete=()=>{db.close();resolve([active.result,records.result])}
    tx.onabort=()=>reject(tx.error)
  }
})`

import {draft} from './helpers/creation-input.mjs'
import {steps,startAttempt} from '../src/application/creation/temporary.ts'
import {productionKey} from '../src/application/creation/coordinator.ts'

function complete(origin,mode){
  const a=startAttempt(mode,origin)
  return {...a,step:'review',visited:steps,draft:{...draft(),mode,money:'4,50'}}
}
const click=(p,selector)=>p('document.querySelector('+JSON.stringify(selector)+').click()')
async function restore(p,a){
  await p('sessionStorage.setItem('+JSON.stringify(productionKey)+','+JSON.stringify(JSON.stringify(a))+')')
  await click(p,'.create-entry')
  await wait(p,'document.querySelector(".cw-center .primary")')
  await click(p,'.cw-center .primary')
  await wait(p,'document.querySelector("footer .primary:enabled")')
}
async function production(t){
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  return new URL(server.resolvedUrls.local[0]).origin
}

test('C3 09–12, 17–23, 27–32, 50–51 · confirmación real, selección y reinicio',{timeout:120000},async t=>{
  const url=await production(t),dir=profile(t),bin=executable()
  let previous
  await session(dir,async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    for(const mode of ['new','transcription']){
      const a=complete(previous?{kind:'selected',id:previous,revision:1}:{kind:'first'},mode)
      if(previous)await click(p,'.selector-trigger')
      const before=await p(read)
      await restore(p,a)
      await click(p,'footer .primary')
      await wait(p,'document.querySelector("dialog[open]")')
      assert.equal(await p('document.activeElement.innerText'),'Volver a revisar')
      assert.equal(await p('document.querySelector("dialog[open]").innerText.includes("anterior")'),!!previous)
      for(const [width,height] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080]]){
        await p.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
        assert.equal(await p(`(()=>{
          const [a,b]=document.querySelectorAll('dialog[open] button')
          return a.getBoundingClientRect().bottom<=b.getBoundingClientRect().top &&
            [...document.querySelectorAll('.cw,footer,dialog[open],dialog[open] button')].every(n=>
              n.scrollWidth<=n.clientWidth+1 && n.getBoundingClientRect().height>=44)
        })()`),true,String(width))
      }
      await click(p,'dialog[open] button')
      assert.deepEqual(await p(read),before)
      await click(p,'footer .primary')
      await p("(()=>{const b=document.querySelector('dialog[open] .primary');b.click();b.click()})()")
      await wait(p,'document.querySelector(".selector-trigger")')
      assert.equal(await p('document.querySelector("nav .active").innerText.trim()'),'Jugar')
      const [id,rows]=await p(read)
      assert.equal(id,a.id)
      assert.equal(rows.length,previous?2:1)
      if(previous)assert.deepEqual(rows.find(r=>r.character.id===previous),before[1][0])
      const c=rows.find(r=>r.character.id===id).character
      assert.equal(c.money,4.5)
      assert.equal(c.inventory[0].name,'Ámbar')
      assert.equal(c.miracles[0].name,'Aura')
      assert.equal(await p('sessionStorage.getItem('+JSON.stringify(productionKey)+')'),null)
      await click(p,'nav button:last-child')
      await wait(p,'document.querySelector("main").textContent.includes("Aura")')
      previous=id
    }
  },bin)
  await session(dir,async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".selector-trigger")?.innerText.includes("Luz")')
    assert.equal((await p(read))[0],previous)
    await click(p,'.selector-trigger')
    await wait(p,'document.querySelectorAll(".cards button").length===2')
    assert.ok(await p('document.querySelector(".cards [aria-current=true]").textContent.includes("'+previous+'")'))
  },bin)
})

const key=async(p,key,windowsVirtualKeyCode)=>{
  for(const type of ['keyDown','keyUp'])await p.command('Input.dispatchKeyEvent',{type,key,code:key,windowsVirtualKeyCode,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})})
}
async function activate(p,selector){
  for(let i=0;i<100;i++){
    if(await p('document.activeElement.matches('+JSON.stringify(selector)+')')){
      await key(p,'Enter',13)
      return
    }
    await key(p,'Tab',9)
  }
  throw Error('Inaccesible con teclado '+selector)
}
test('C3 07, 11, 20, 49–50 · navegación, revisión incompleta y cancelación por teclado',{timeout:90000},async t=>{
  const url=await production(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    await activate(p,'.create-entry')
    await wait(p,'document.querySelector(".cw-choices")')
    await activate(p,'.cw-choices button')
    await wait(p,'document.querySelector("input")')
    await key(p,'Tab',9)
    await p.command('Input.insertText',{text:'Nara'})
    await wait(p,'document.querySelector("input").value==="Nara"')
    for(let i=0;i<6;i++)await activate(p,'footer .later')
    await wait(p,'document.querySelector("footer .primary:disabled")')
    await activate(p,'.cw-row')
    await wait(p,'document.querySelector("input").value==="Nara"')
    await key(p,'Escape',27)
    await wait(p,'document.querySelector("dialog[open]")')
    assert.equal(await p('document.activeElement.innerText'),'Seguir editando')
    await activate(p,'dialog .danger')
    await wait(p,'document.activeElement.matches(".create-entry")')
    assert.equal((await p(read))[1].length,0)
  },executable())
})

test('C3 38, 40, 43, 45 · recarga durante envío y retirada fallida sin duplicado',{timeout:90000},async t=>{
  const url=await production(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    const a=complete({kind:'first'},'new')
    await restore(p,a)
    await p('IDBFactory.prototype.open=()=>({});void 0')
    await click(p,'footer .primary')
    await click(p,'dialog[open] .primary')
    const raw='sessionStorage.getItem('+JSON.stringify(productionKey)+')'
    await wait(p,'JSON.parse('+raw+').uncertain')
    await p.command('Page.reload')
    for(let i=0;i<100;i++){
      try{if(await p('!!document.querySelector(".create-entry")'))break}catch{ /* cambio de documento */ }
      await new Promise(resolve=>setTimeout(resolve,30))
    }
    await wait(p,'document.querySelector(".create-entry")')
    await click(p,'.create-entry')
    const check='.cw-center article div button'
    await wait(p,'document.querySelector(".cw-center article div button")')
    const original=await p(raw)
    await click(p,check)
    await wait(p,'document.body.innerText.includes("Autorizar revisión")')
    assert.equal(await p(raw),original)
    assert.equal((await p(read))[1].length,0)
    await click(p,check+':last-child')
    await wait(p,'document.querySelector("footer .primary:enabled")')
    await p("Storage.prototype.removeItem=()=>{throw Error('retirada')};void 0")
    await activate(p,'footer .primary')
    await activate(p,'dialog[open] .primary')
    await wait(p,'document.body.innerText.includes("No se pudo retirar")')
    assert.equal((await p(read))[0],a.id)
    await click(p,'.selector-trigger')
    await click(p,'.create-entry')
    await click(p,check)
    await wait(p,'document.body.innerText.includes("Abrir ficha coincidente")')
    await click(p,check+':last-child')
    await wait(p,'document.querySelector(".selector-trigger")')
    assert.equal((await p(read))[1].length,1)
  },executable())
})

test('C3 DC3-05 · fallo al marcar obliga a confirmar en memoria sin perder el ID',{timeout:90000},async t=>{
  const url=await production(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    const a=complete({kind:'first'},'transcription')
    await restore(p,a)
    await p("Storage.prototype.setItem=()=>{throw Error('cuota')};void 0")
    await click(p,'footer .primary')
    await click(p,'dialog[open] .primary')
    await wait(p,'document.body.innerText.includes("Confirmar creación con borrador en memoria")')
    assert.equal((await p(read))[1].length,0)
    await click(p,'dialog[open] .primary')
    await wait(p,'document.querySelector(".selector-trigger")')
    assert.equal((await p(read))[0],a.id)
  },executable())
})

test('C3 08, 35–36 · cambio de revisión y selección desde otra pestaña',{timeout:90000},async t=>{
  const url=await production(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector("[data-demo]")')
    await click(p,'[data-demo]')
    await wait(p,'document.querySelector(".selector-trigger")')
    const [id]=await p(read)
    const q=await tab(url)
    await wait(q,'document.querySelector(".selector-trigger")')
    await click(p,'.selector-trigger')
    const a=complete({kind:'selected',id,revision:1},'new')
    await restore(p,a)
    await click(q,'[aria-label="Modificar Vida"] button')
    await wait(q,'document.querySelector(".save-status").textContent==="Guardado"')
    assert.equal((await q(read))[1][0].revision,2)
    await click(p,'footer .primary')
    await click(p,'dialog[open] .primary')
    await wait(p,'document.querySelector("dialog[open] [role=alert]")')
    assert.equal((await p(read))[1].length,1)
    await click(q,'.selector-trigger')
    await restore(q,complete({kind:'selected',id,revision:2},'new'))
    await click(q,'footer .primary')
    await click(q,'dialog[open] .primary')
    await wait(q,'document.querySelector(".selector-trigger")?.innerText.includes("Luz")')
    await click(p,'dialog[open] .primary')
    await wait(p,'document.querySelector("dialog[open] [role=alert]")')
    const [active,rows]=await p(read)
    assert.notEqual(active,id)
    assert.equal(rows.length,2)
    assert.ok(!rows.some(r=>r.character.id===a.id))
  },executable())
})

test('C3 46 · StrictMode de desarrollo, entrada en memoria y una sola inserción al recuperar un borrador',{timeout:90000},async t=>{
  const server=await createServer({cacheDir:'node_modules/.vite-c3-strict',server:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    await p("void Object.defineProperty(window,'sessionStorage',{get(){throw Error('denegado')}})")
    await click(p,'.create-entry')
    await wait(p,'document.querySelector(".cw-choices")')
    assert.ok(await p('document.body.innerText.includes("continuar en memoria")'))
    await click(p,'.cw-choices button')
    await wait(p,'document.querySelector("[data-saved=false]")')
    assert.equal((await p(read))[1].length,0)
    await click(p,'.cw header button')
    await wait(p,'document.querySelector(".create-entry")')
    await p.command('Page.navigate',{url})
    for(let i=0;i<150;i++){
      try{if(await p('!!document.querySelector(".create-entry") && !!window.sessionStorage'))break}catch{ /* recarga */ }
      await new Promise(resolve=>setTimeout(resolve,40))
    }
    const a=complete({kind:'first'},'new')
    await restore(p,a)
    await p("window.inserts=0;const add=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(...args){if(this.name==='characters')window.inserts++;return add.apply(this,args)};void 0")
    await click(p,'footer .primary')
    await click(p,'dialog[open] .primary')
    await wait(p,'document.querySelector(".selector-trigger")')
    assert.equal(await p('window.inserts'),1)
    assert.equal((await p(read))[0],a.id)
  },executable())
})

test('OBS-C3-01 · retirada en recuperación, sin reintento ni escrituras automáticas',{timeout:90000},async t=>{
  const url=await production(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".create-entry")')
    await click(p,'[data-demo]')
    await wait(p,'document.querySelector(".selector-trigger")')
    const before=await p(read)
    const a={...complete({kind:'selected',id:before[0],revision:1},'new'),uncertain:true}
    const raw=JSON.stringify(a)
    const key=JSON.stringify(productionKey)
    await p(`new Promise((resolve,reject)=>{
      const req=indexedDB.open('uroboros-character')
      req.onerror=()=>reject(req.error)
      req.onsuccess=()=>{
        const db=req.result
        const tx=db.transaction('settings','readwrite')
        tx.objectStore('settings').add(true,['retiredCharacterId','${a.id}'])
        tx.onabort=()=>reject(tx.error)
        tx.oncomplete=()=>{db.close();resolve(true)}
      }
    })`)
    await p(`sessionStorage.setItem(${key},${JSON.stringify(raw)})
      window.writes=0
      const transaction=IDBDatabase.prototype.transaction
      IDBDatabase.prototype.transaction=function(...args){
        if(args[1]==='readwrite')window.writes++
        return transaction.apply(this,args)
      }
      for(const method of ['setItem','removeItem','clear']){
        const original=Storage.prototype[method]
        Storage.prototype[method]=function(...args){
          window.writes++
          return original.apply(this,args)
        }
      };void 0`)
    await click(p,'.selector-trigger')
    await click(p,'.create-entry')
    await wait(p,'document.querySelector(".cw-center article div button")')
    await click(p,'.cw-center article div button')
    await wait(p,'document.body.innerText.includes("Este identificador ya no está disponible")')
    assert.deepEqual(await p('[...document.querySelectorAll(".cw-center article div button")].map(b=>b.innerText)'),['Comprobar resultado'])
    assert.equal(await p('sessionStorage.getItem('+key+')'),raw)
    assert.equal(await p('window.writes'),0)
    assert.deepEqual(await p(read),before)
  },executable())
})
