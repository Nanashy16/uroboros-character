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

test('CA05-008/009 · armas V2, foco, cancelación, sustitución y Jugar',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const first=await tab(url)
    const a=await seed(first)
    a.schemaVersion=2
    const c=a.character
    c.inventory=Array.from({length:80},(_,i)=>({
      id:'pieza'+i,name:i<3?'Espada':'Arma'+i,category:'Armas',quantity:1,kind:'instance',origins:[],
      notes:'Marca'+i,properties:Array.from({length:i===2?12:1},(_,j)=>({id:String(j),name:'Runa',value:j})),
      weapon:{id:'antes'+i,name:i===2?'X'.repeat(120):'Espada',tier:2,damage:i+'d6'+'Z'.repeat(130),impact:2}
    }))
    c.equipment={assignments:[{itemId:'pieza0',slots:['mainHand']},{itemId:'pieza1',slots:['secondaryHand']}]}
    await raw(first,'c.put('+JSON.stringify(a)+')')
    const p=await tab(url)
    const saved='document.querySelector(".save-status")?.textContent==="Guardado"'
    await wait(p,saved)
    await click(p,'nav button:nth-child(3)')
    const edit='[aria-label="Editar arma Espada · fila 3"]'
    await click(p,edit)
    await geometry(p)
    await key(p,'Escape',27)
    await wait(p,`document.activeElement.matches('${edit}')`)
    await click(p,'.stock > .weapon-reference summary')
    await wait(p,'document.querySelectorAll(".weapon-reference tbody tr").length===11')
    await click(p,edit)
    await click(p,'dialog summary')
    await wait(p,'document.querySelector("dialog details select")')
    await geometry(p)
    await p('(()=>{const n=document.querySelector("dialog details select");n.value="1";n.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await wait(p,'document.querySelector("dialog details").innerText.includes("Espadón T0")')
    await click(p,'dialog details button')
    assert.equal(await p('document.querySelector("dialog textarea").value'),'5 + 1d8')
    await key(p,'Escape',27)
    await wait(p,'!document.querySelector("dialog")')
    assert.deepEqual((await raw(p)).rows[0],a)
    const hold='[aria-label="Empuñar Espada · fila 3"]'
    for(const commit of [false,true]){
      await click(p,hold)
      await p('(()=>{const n=document.querySelector("dialog select");n.value="mainHand+secondaryHand";n.dispatchEvent(new Event("change",{bubbles:true}))})()')
      await wait(p,'document.querySelector("dialog [role=alert]")?.innerText.includes("pieza1")')
      assert.match(await p('document.querySelector("dialog [role=alert]").innerText'),/pieza0/)
      if(commit)await click(p,'dialog button[type=submit]',true)
      else{
        await geometry(p)
        await key(p,'Escape',27)
      }
      await wait(p,`!document.querySelector("dialog") && document.activeElement.matches('${hold}') && ${saved}`)
      const row=(await raw(p)).rows[0]
      if(commit)c.equipment.assignments=[{itemId:'pieza2',slots:['mainHand','secondaryHand']}]
      assert.deepEqual(row.character,c)
      assert.equal(row.revision,a.revision+Number(commit))
    }
    const q=await tab(url)
    await wait(q,saved)
    await click(q,'nav button:first-child')
    await wait(q,'document.querySelector(".weapon-card")?.innerText.includes("Marca2")')
    assert.equal(await q('document.querySelectorAll(".weapon-card").length'),1)
    assert.equal(await q('document.querySelector(".weapon-slot").textContent'),'Ambas manos')
  })
})

test('CA05-010/011 · protección, teclado, geometría, guardado y consulta compartida',async t=>{
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const first=await tab(url)
    const a=await seed(first)
    a.schemaVersion=2
    a.character.inventory=[{kind:'instance',id:'a',quantity:1,category:'Equipo',name:'Cota',origins:[],
      defense:{id:'original',name:'Cota',tier:0,durability:1}}]
    a.character.equipment={assignments:[{itemId:'a',slots:['armor:0']}]}
    await raw(first,'c.put('+JSON.stringify(a)+')')
    const p=await tab(url)
    const saved='document.querySelector(".save-status")?.textContent==="Guardado"'
    await wait(p,saved)
    await click(p,'nav button:nth-child(3)')
    const edit='.defense-actions button'
    await click(p,edit)
    await wait(p,'document.activeElement.matches("dialog input")')
    await geometry(p)
    await key(p,'Escape',27)
    await wait(p,'document.activeElement.matches(".defense-actions button")')
    assert.deepEqual((await raw(p)).rows[0],a)
    await click(p,'.equipment-controls button:nth-child(2)',true)
    await wait(p,'document.querySelector(".durability-value")?.textContent.includes("Agotada") && '+saved)
    const stored=(await raw(p)).rows[0]
    assert.equal(stored.revision,a.revision+1)
    a.character.inventory[0].defense.durability=0
    assert.deepEqual(stored.character,a.character)
    const q=await tab(url)
    await wait(q,saved)
    const detail='document.querySelector(".combat-detail").textContent'
    const play=await q(detail)
    assert.match(play,/Agotada/)
    await click(q,'nav button:nth-child(2)')
    await wait(q,'document.querySelector(".sheet-stats")')
    assert.equal(await q(detail),play)
  })
})
