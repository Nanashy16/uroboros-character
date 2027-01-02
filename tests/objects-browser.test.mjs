import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview } from 'vite'
import { profile, session } from './helpers/chrome.mjs'
import { click, raw, seed, wait } from './helpers/trash-ui.mjs'
import { geometry } from './helpers/editor-geometry.mjs'

test('V2 · copia verificada, conciliación, individualización y persistencia',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const first=await tab(url)
    const a=await seed(first)
    const c=a.character
    c.equipment={armor:[],mainHand:{id:'w',name:'Lanza',tier:2,damage:'1d6',impact:3}}
    c.inventory=[{id:'l',name:'Lanza',category:'Manual',quantity:4,equippedQuantity:1}]
    await raw(first,'c.put('+JSON.stringify(a)+')')
    const p=await tab(url)
    const saved='document.querySelector(".save-status")?.textContent==="Guardado"'
    await wait(p,saved)
    await click(p,'nav button:nth-child(3)')
    await click(p,'[data-convert]')
    await wait(p,'document.querySelector("dialog[open] input[type=file]")')
    const file={format:'uroboros',app:'uroboros-character',kind:'character',formatVersion:1,
      exportedAt:new Date().toISOString(),records:[a]}
    const select=async doc=>p(`(()=>{
      const dt=new DataTransfer()
      dt.items.add(new File([JSON.stringify(${JSON.stringify(doc)})],"ficha.json",{type:"application/json"}))
      const n=document.querySelector("dialog input[type=file]")
      n.files=dt.files
      n.dispatchEvent(new Event("change",{bubbles:true}))
    })()`)
    await select({...file,records:[{...a,revision:7}]})
    await wait(p,'document.querySelector("dialog").innerText.includes("exacta")')
    await select(file)
    await wait(p,'document.querySelector("dialog").innerText.includes("Copia verificada")')
    await p(`(()=>{
      const n=document.querySelector("dialog select")
      n.value="reserved:0"
      n.dispatchEvent(new Event("change",{bubbles:true}))
      window.confirm=()=>false
    })()`)
    await geometry(p)
    const confirm='dialog .inventory-form > button:last-child'
    await click(p,confirm)
    assert.deepEqual((await raw(p)).rows[0],a)
    await p('window.confirm=()=>true')
    await click(p,confirm,true)
    await wait(p,'!document.querySelector("dialog") && '+saved)
    const migrated=(await raw(p)).rows[0]
    assert.equal(migrated.schemaVersion,2)
    assert.equal(migrated.revision,a.revision+1)
    assert.equal(migrated.createdAt,a.createdAt)
    assert.equal(migrated.character.inventory[0].quantity,3)
    assert.equal(migrated.character.inventory[0].equippedQuantity,0)
    await click(p,'[aria-label^="Individualizar Lanza"]')
    await wait(p,'document.activeElement.matches("textarea")')
    await p.command('Input.insertText',{text:'Muesca'})
    await click(p,'dialog button[type=submit]',true)
    await wait(p,'!document.querySelector("dialog") && '+saved)
    const final=(await raw(p)).rows[0]
    assert.equal(final.revision,a.revision+2)
    assert.equal(final.character.inventory[0].quantity,2)
    assert.equal(final.character.inventory[1].notes,'Muesca')
    const reload=await tab(url)
    await wait(reload,saved)
    await click(reload,'nav button:nth-child(3)')
    await wait(reload,'document.body.innerText.includes("Muesca")')
    assert.deepEqual((await raw(reload)).rows[0],final)
  })
})
