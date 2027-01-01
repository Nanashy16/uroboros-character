import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { click, key, raw, seed, wait } from './helpers/trash-ui.mjs'
import { geometry } from './helpers/editor-geometry.mjs'

test('CA05-006/007 · inventario, teclado, geometría y recarga',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const first=await tab(url)
    const a=await seed(first)
    const c=a.character
    c.inventory=Array.from({length:100},(_,i)=>({
      id:String(i),name:i<2?'Venda':'Objeto'+i+'x'.repeat(100),category:'Manual'+'y'.repeat(80),
      quantity:i===0?3:i===1?2:Number.MAX_SAFE_INTEGER,equippedQuantity:i===0?2:0
    }))
    await raw(first,'c.put('+JSON.stringify(a)+')')
    const p=await tab(url)
    const saved='document.querySelector(".save-status")?.textContent==="Guardado"'
    await wait(p,saved)
    await click(p,'nav button:nth-child(3)')
    const edit='[aria-label="Editar Venda · fila 1"]'
    await click(p,edit)
    await wait(p,'document.activeElement.matches("dialog input")')
    await geometry(p)
    await key(p,'Escape',27)
    await wait(p,`document.activeElement.matches('${edit}')`)
    const submit='dialog button[type=submit]'
    await click(p,'[aria-label="Retirar Venda · fila 1"]')
    await p('document.querySelector("dialog input").select()')
    await p.command('Input.insertText',{text:'2'})
    await wait(p,'document.querySelector("dialog button:disabled")')
    await p('window.confirm=()=>true')
    await click(p,'dialog button[type=button]')
    await click(p,'[aria-label="Retirar Venda · fila 1"]')
    await click(p,submit,true)
    await wait(p,'!document.querySelector("dialog") && '+saved)
    c.inventory[0].quantity=2
    assert.deepEqual((await raw(p)).rows[0].character,c)
    await click(p,'[aria-label="Eliminar Venda · fila 1"]')
    await wait(p,'document.querySelector("dialog button:disabled")')
    await key(p,'Escape',27)
    const consume='[aria-label="Consumir Venda · fila 2"]'
    await click(p,consume)
    await click(p,submit,true)
    await wait(p,'!document.querySelector("dialog") && '+saved)
    c.inventory[1].quantity=1
    const q=await tab(url)
    await wait(q,saved)
    await click(q,'nav button:nth-child(3)')
    for(const accepted of [false,true]){
      await q('window.confirm=()=>'+accepted)
      await click(q,consume)
      await click(q,submit)
      await wait(q,'!document.querySelector("dialog") && '+saved)
      if(accepted)c.inventory.splice(1,1)
      const row=(await raw(q)).rows[0]
      assert.deepEqual(row.character,c)
      assert.equal(row.revision,a.revision+2+Number(accepted))
      await wait(q,`document.activeElement.matches('${accepted?'[aria-label^="Editar Objeto2"]':consume}')`)
    }
  })
})
