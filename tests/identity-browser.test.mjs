import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { add, click, key, raw, seed, size, visible, wait } from './helpers/trash-ui.mjs'

const open = async p => {
  await click(p,'nav button:nth-child(2)')
  await click(p,'.identity-open:enabled')
  await visible(p,'#edit-name')
}
const type = (p,id,text) => p(`(()=>{
  const n=document.querySelector('#edit-'+${JSON.stringify(id)})
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),'value').set.call(n,${JSON.stringify(text)})
  n.dispatchEvent(new Event('input',{bubbles:true}))
})()`)
const review = '.identity-editor .primary'
const confirm = '.identity-actions button:nth-child(3)'

test('Identidad · producción, teclado, homónimos, reapertura y dos pestañas', async t => {
  const outDir = profile(t)
  await build({ build: { outDir }, logLevel:'error' })
  const server = await preview({ build:{outDir},preview:{host:'127.0.0.1',port:0} })
  t.after(()=>server.close())
  const url = new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t), async tab => {
    const p = await tab(url)
    const a = await seed(p)
    const initial = await add(p,a,[['otro',a.character.identity.name]])
    await open(p)
    assert.equal(await p('document.querySelector(".identity-editor .primary").disabled'),true)
    await key(p,'Escape',27)
    await wait(p,'document.activeElement.matches(".identity-open")')
    await open(p)
    await type(p,'name','  ')
    await click(p,review)
    await wait(p,'document.activeElement.id==="edit-name" && document.activeElement.matches("[aria-invalid=true]")')
    await p('window.confirm=()=>false')
    await click(p,'.identity-actions button')
    await visible(p,'#edit-name')
    await p('window.confirm=()=>true')
    await click(p,'.identity-actions button')
    await wait(p,'!document.querySelector(".identity-editor")')
    assert.deepEqual(await raw(p),initial)
    await open(p)
    await type(p,'name','Aria')
    await type(p,'biography','<b>Texto</b>\n'+'ñ'.repeat(1500))
    await click(p,'#edit-add')
    await wait(p,'document.activeElement.id==="edit-trait-3-name"')
    await type(p,'trait-3-name','Rasgo propio')
    await type(p,'trait-3-description','Manual')
    for (const zoom of [100,200]) {
      await p('document.documentElement.style.fontSize="'+zoom+'%"')
      for (const screen of [[320,568],[390,844],[768,1024],[1280,720],[568,320]]) {
        await size(p,screen)
        assert.deepEqual(await p(`(()=>{
          const d=document.querySelector('dialog')
          const errors=[]
          if(d.scrollWidth>d.clientWidth+1) errors.push(['dialog',d.scrollWidth,d.clientWidth])
          if(document.documentElement.scrollWidth>innerWidth+1) errors.push(['document',document.documentElement.scrollWidth,innerWidth])
          for (const n of d.querySelectorAll('button,input,textarea')) {
            if(n.getBoundingClientRect().height<44) errors.push(['height',n.id,n.textContent])
          }
          return errors
        })()`),[],JSON.stringify({zoom,screen}))
      }
    }
    await click(p,review)
    await visible(p,confirm)
    assert.equal(await p('document.querySelector("dialog b")===null'),true)
    await click(p,confirm,true)
    await wait(p,'document.querySelector(".save-status").textContent==="Guardado" && document.querySelector(".selector-trigger").textContent.includes("Aria")')
    const after = await raw(p)
    const saved = after.rows.find(r=>r.character.id===a.character.id)
    assert.equal(saved.revision,2)
    assert.deepEqual(after.rows.find(r=>r.character.id==='otro'),initial.rows.find(r=>r.character.id==='otro'))
    assert.equal(saved.character.racialTraits.length,4)
    assert.deepEqual(saved.character.progression,a.character.progression)
    const q = await tab(url)
    await open(q)
    assert.equal(await q('document.querySelector("#edit-name").value'),'Aria')
    await type(q,'race','Manual')
    await click(q,review)
    await open(p)
    await type(p,'name','Segunda')
    await click(p,review)
    await click(p,confirm)
    await wait(p,'document.querySelector(".save-status").textContent==="Guardado" && document.querySelector(".selector-trigger").textContent.includes("Segunda")')
    await q('window.dispatchEvent(new Event("pageshow"))')
    await visible(q,'dialog [role=alert]')
    assert.equal(await q('document.querySelector("dialog .primary").disabled'),true)
    assert.equal((await raw(q)).rows.find(r=>r.character.id===a.character.id).revision,3)
    await q('window.confirm=()=>true')
    await click(q,'.identity-actions button')
  })
})
