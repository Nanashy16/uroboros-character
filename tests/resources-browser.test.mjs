import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { click, key, raw, seed, wait } from './helpers/trash-ui.mjs'
import { geometry } from './helpers/editor-geometry.mjs'

test('CA05-002–005 · ambos recursos, teclado, geometría, sesión y detalle',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const first=await tab(url)
    const a=await seed(first)
    const c=a.character
    c.resources.health.current=c.resources.mana.current=10
    c.ruleModifiers.maxHealthReduction=15
    c.ruleModifiers.maxManaBonus=7
    await raw(first,'c.put('+JSON.stringify(a)+')')
    const p=await tab(url)
    const saved='document.querySelector(".save-status")?.textContent==="Guardado"'
    await wait(p,saved)
    await p('window.confirm=()=>true')
    let revision=a.revision
    for(const [name,field] of [['Vida','health'],['Maná','mana']]){
      const controls='[aria-label="Modificar '+name+'"]'
      const trigger=controls+' button:last-child'
      assert.deepEqual(await p(`[...document.querySelectorAll('${controls} button')].map(n=>n.textContent)`),['-1','+1','Ajustar'])
      await p(`document.querySelector('${trigger}').focus()`)
      await key(p,'Enter',13)
      await wait(p,'document.activeElement.matches("dialog input")')
      await p.command('Input.insertText',{text:'0,5'})
      await wait(p,'document.querySelector("dialog [role=status]").innerText.includes("9.5 / 20")')
      if(field==='health') await geometry(p)
      await key(p,'Escape',27)
      await wait(p,`document.activeElement.matches('${trigger}')`)
      assert.equal((await raw(p)).rows[0].revision,revision)
      for(const [index,input,value] of [[0,'7',3],[1,'5',8],[2,'4',4],[2,'5',5],[0,'2',4]]){
        if(input==='2'){
          await p(`(()=>{const [minus,plus]=document.querySelectorAll('${controls} button')
            plus.click();plus.click();minus.click()})()`)
          await wait(p,`${saved} && document.querySelector('${controls}').parentElement.querySelector('strong').textContent==='6'`)
          revision++
        }
        await click(p,trigger)
        await wait(p,'document.activeElement.matches("dialog input")')
        await p(`(()=>{const n=document.querySelector('dialog select');n.selectedIndex=${index};n.dispatchEvent(new Event('change',{bubbles:true}))})()`)
        await p.command('Input.insertText',{text:input})
        await wait(p,'document.querySelector("dialog button[type=submit]:enabled")')
        await click(p,'dialog button[type=submit]',true)
        await wait(p,'!document.querySelector("dialog") && '+saved)
        const row=(await raw(p)).rows[0]
        assert.equal(row.revision,++revision)
        c.resources[field].current=value
        assert.deepEqual(row.character,c)
      }
    }
    const detail='document.querySelector(".combat-detail").textContent'
    const play=await p(detail)
    await click(p,'nav button:nth-child(2)')
    await wait(p,'document.querySelector(".sheet-stats")')
    assert.equal(await p(detail),play)
    const q=await tab(url)
    await wait(q,saved)
    assert.equal(await q(detail),play)
  })
})
