import test from 'node:test'
import assert from 'node:assert/strict'
import {build, preview} from 'vite'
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

test('C3 09–12, 17–23, 27–32, 46, 50–51 · confirmación real, selección y reinicio',{timeout:120000},async t=>{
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
