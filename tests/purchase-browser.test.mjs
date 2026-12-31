import { geometry } from './helpers/editor-geometry.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { add, click, key, raw, shot, seed, visible, wait } from './helpers/trash-ui.mjs'

const trigger = '.xp-panel .identity-open:nth-of-type(2)'
const confirm = '.identity-actions button:nth-child(3)'
async function choose(p) {
  await click(p,'nav button:nth-child(2)')
  await click(p,trigger)
  await wait(p,'document.activeElement.id==="edit-purchase"')
  await p(`(()=>{
    const n=document.activeElement
    n.value=JSON.stringify({kind:'attribute',key:'vitality'})
    n.dispatchEvent(new Event('change',{bubbles:true}))
  })()`)
  await wait(p,'document.querySelector("#purchase-summary").innerText.includes("20 → 0")')
}

test('Compra · saldo exacto, cancelación, dos pestañas, doble clic, Jugar y reapertura',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const seedTab=await tab(url)
    const a=await seed(seedTab)
    a.character.progression.availableXp=20
    a.character.attributes.strength.skills[0].name='Nombre'.repeat(30)
    await raw(seedTab,'c.put('+JSON.stringify(a)+')')
    const before=await add(seedTab,a,[['otro','Otro']])
    const p=await tab(url)
    await choose(p)
    await geometry(p)
    await shot(p,'mejora',[390,844])
    await p('window.confirm=()=>true')
    await key(p,'Escape',27)
    await wait(p,'document.activeElement.matches("'+trigger+'")')
    assert.deepEqual(await raw(p),before)
    const q=await tab(url)
    await choose(q)
    await click(q,'dialog .primary')
    await visible(q,confirm)
    await p.command("Page.bringToFront")
    await choose(p)
    await click(p,'dialog .primary')
    await visible(p,confirm)
    await wait(p,'document.activeElement.id==="edit-title"')
    await geometry(p)
    await shot(p,'resumen',[768,1024])
    // Abortar tras encolar el registro obliga a comprobar la transacción real.
    await p(`(()=>{
      const put=IDBObjectStore.prototype.put
      IDBObjectStore.prototype.put=function(...args){
        const request=put.apply(this,args)
        if(this.name==='characters'){
          IDBObjectStore.prototype.put=put
          this.transaction.abort()
        }
        return request
      }
    })()`)
    await click(p,confirm,true)
    await wait(p,'document.querySelector(".session-panel")?.innerText.includes("No se pudo acceder al almacenamiento local")')
    assert.deepEqual(await raw(p),before)
    await wait(p,'document.activeElement.matches(".session-panel p") && document.activeElement.innerText.includes("compra")')
    await shot(p,'reintento',[390,844])
    await click(p,'.session-panel button')
    await wait(p,'document.querySelector(".save-status").textContent==="Guardado" && document.querySelector(".sheet-stats strong").textContent==="38"')
    const after=await raw(p)
    const expected=structuredClone(a.character)
    expected.attributes.vitality.value=3
    expected.progression.availableXp=0
    expected.resources.health.maximum=38
    expected.combat.initiative=9
    const saved=after.rows.find(r=>r.character.id===expected.id)
    assert.equal(saved.revision,2)
    assert.deepEqual(saved.character,expected)
    assert.deepEqual(after.rows.find(r=>r.character.id==='otro'),before.rows.find(r=>r.character.id==='otro'))
    await q.command("Page.bringToFront")
    await q('window.dispatchEvent(new Event("pageshow"))')
    await visible(q,'dialog [role=alert]')
    assert.equal(await q('document.querySelector("dialog .primary").disabled'),true)
    const r=await tab(url)
    await visible(r,'.combat-card')
    assert.deepEqual(await r('[...document.querySelectorAll(".resource-value strong,.combat-card strong")].slice(0,3).map(n=>n.textContent)'),['35','13','9'])
    assert.equal(await r('document.querySelector(".resource-value span").textContent.trim()'),'/ 38')
    await click(r,'nav button:nth-child(2)')
    await click(r,trigger)
    await r(`(()=>{
      const n=document.querySelector('#edit-purchase')
      n.value=JSON.stringify({kind:'skill',key:'vitality',index:0,id:'presencia'})
      n.dispatchEvent(new Event('change',{bubbles:true}))
    })()`)
    await wait(r,'document.querySelector("#purchase-summary").innerText.includes("insuficiente")')
    assert.equal(await r('document.querySelector("dialog .primary").disabled'),true)
    assert.deepEqual(await raw(r),after)
  })
})
