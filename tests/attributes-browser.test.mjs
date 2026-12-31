import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { add, click, key, raw, shot, seed, size, visible, wait } from './helpers/trash-ui.mjs'

const open = async p => {
  await click(p,'nav button:nth-child(2)')
  await click(p,'.dashboard-section .identity-open:enabled')
  await visible(p,'#edit-strength')
}
const type = (p,id,text) => p(`(()=>{
  const n=document.querySelector('#edit-'+${JSON.stringify(id)})
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(n),'value').set.call(n,${JSON.stringify(text)})
  n.dispatchEvent(new Event('input',{bubbles:true}))
})()`)
const review = '.identity-editor .primary'
const confirm = '.identity-actions button:nth-child(3)'

test('Atributos · producción, teclado, recursos, reapertura y dos pestañas', async t => {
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
    await key(p,'Escape',27)
    await wait(p,'document.activeElement.matches(".dashboard-section .identity-open")')
    await key(p,'Enter',13)
    await visible(p,'#edit-strength')
    await key(p,'Tab',9)
    await wait(p,'document.activeElement.id==="edit-strength-0-name" && document.activeElement.matches(":focus-visible")')
    await type(p,'strength','')
    await click(p,review)
    await wait(p,'document.activeElement.getAttribute("aria-describedby")==="error-strength"')
    await type(p,'strength','-1')
    await type(p,'energy','-1')
    await click(p,'#edit-strength-add')
    await type(p,'strength-3-name','A'.repeat(500))
    await type(p,'strength-3-value','0')
    async function geometry() {
      for (const zoom of [100,200]) {
        await p('document.documentElement.style.fontSize="'+zoom+'%"')
        for (const screen of [[320,568],[390,844],[768,1024],[1280,720],[568,320]]) {
          await size(p,screen)
          assert.deepEqual(await p(`(()=>{
            const d=document.querySelector('dialog'), errors=[], boxes=[]
            if(d.scrollWidth>d.clientWidth+1 || document.documentElement.scrollWidth>innerWidth+1) errors.push('ancho')
            for(const n of d.querySelectorAll('input,button')) {
              const b=n.getBoundingClientRect()
              if(b.width<44 || b.height<44 || !(n.labels?.length || n.innerText)) errors.push(n.outerHTML.slice(0,100))
              if(boxes.some(a=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top)) errors.push('solape')
              boxes.push(b)
            }
            return errors
          })()`),[],JSON.stringify({zoom,screen}))
        }
      }
      await p('document.documentElement.style.fontSize="100%"')
    }
    await geometry()
    await click(p,review)
    await visible(p,confirm)
    await geometry()
    await p('window.confirm=()=>true')
    await click(p,'.identity-actions button')
    assert.deepEqual(await raw(p),initial)
    const q=await tab(url)
    await open(q)
    await type(q,'strength','5')
    await click(q,review)
    await p.command("Page.bringToFront")
    await open(p)
    await p('document.querySelector("dialog").scrollTop=0')
    await shot(p,'edicion',[390,844])
    await type(p,'intelligence','-1')
    await click(p,review)
    await visible(p,confirm)
    await wait(p,'document.querySelector("dialog .primary").disabled && document.querySelector("dialog").innerText.includes("PV actuales · 35 → 34") && document.querySelector("dialog").innerText.includes("PM actuales · 13 → 11")')
    await shot(p,'revision',[1280,900])
    await click(p,'dialog input[type=checkbox]')
    await click(p,'.identity-actions button:nth-child(2)')
    await click(p,review)
    await wait(p,'document.querySelector("dialog .primary").disabled')
    await click(p,'dialog input[type=checkbox]')
    await click(p,confirm,true)
    await wait(p,'document.querySelector(".save-status").textContent==="Guardado" && document.querySelector(".sheet-stats strong").textContent==="34"')
    const after=await raw(p)
    assert.equal(after.rows.find(r=>r.character.id===a.character.id).revision,2)
    assert.deepEqual(after.rows.find(r=>r.character.id==='otro'),initial.rows.find(r=>r.character.id==='otro'))
    await q.command("Page.bringToFront")
    await q('window.dispatchEvent(new Event("pageshow"))')
    await visible(q,'dialog [role=alert]')
    assert.equal(await q('document.querySelector("dialog .primary").disabled'),true)
    await q('window.confirm=()=>true')
    await click(q,'.identity-actions button')
    const r=await tab(url)
    await visible(r,'.combat-card')
    assert.deepEqual(await r('[...document.querySelectorAll(".resource-value strong,.combat-card strong")].slice(0,4).map(n=>n.textContent)'),['34','11','8','15'])
    await click(r,'nav button:nth-child(2)')
    await visible(r,'.sheet-stats')
    assert.deepEqual(await r('[...document.querySelectorAll(".sheet-stats strong")].map(n=>n.textContent)'),['34','11','8','15'])
    assert.deepEqual(await raw(r),after)
    await shot(r,'ficha',[768,1024])
  })
})
