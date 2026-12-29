import test from 'node:test'
import assert from 'node:assert/strict'
import {build,preview} from 'vite'
import {profile,session} from './helpers/chrome.mjs'
import {sizes,wait,visible,click,key,shot,size,seed,raw,add,geometry,contrast} from './helpers/trash-ui.mjs'

const phone=[390,844],mini=[320,568],desktop=[1366,768],tablet=[768,1024]
const target='[data-move][data-id="luz-02"]'
const bin='[data-id="luz-02"] '
const confirm='[data-confirm]'
const cancel='[data-cancel]'
const check='[type=checkbox]'
const active='[data-move]'
const toast='.outcome'
const trigger='.selector-trigger'
const view='[data-view]'
const press=p=>key(p,'Escape',27)
const focused=(p,q)=>wait(p,'document.activeElement?.matches('+JSON.stringify(q)+')')
const date='2026-03-01T10:00:00.000Z'

test('C129 · papelera de producción, perfil aislado',{timeout:160000},async t=>{
  const outDir=profile(t),dir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  let a,initial
  await session(dir,async tab=>{
    const p=await tab(url)
    await t.test('C001 C003–006 C010–012 C015 C026 C065 C093–094 · selector y asistente',async()=>{
      a=await seed(p)
      initial=await add(p,a,[['luz-01','Luz del Alba'],['luz-02','Luz del Alba']])
      await click(p,trigger)
      await visible(p,target)
      await shot(p,'V01-selector',desktop)
      await shot(p,'V02-activo',phone)
      await shot(p,'V03-homonimos',tablet)
      assert.deepEqual(await p('[...document.querySelectorAll("[data-open]")].map(x=>x.dataset.id)'),[a.character.id,'luz-01','luz-02'])
      assert.ok(await p('document.querySelector("time").innerText===new Date(document.querySelector("time").dateTime).toLocaleString("es-ES")'))
      await click(p,'.card-detail')
      await click(p,view)
      await wait(p,'document.body.innerText.includes("La papelera está vacía")')
      await shot(p,'V07-vacia',mini)
      await click(p,view)
      await click(p,'.create-entry')
      await visible(p,'.cw-choices')
      await shot(p,'V20-asistente',desktop)
      await click(p,'.cw header button')
      await visible(p,target)
      assert.deepEqual(await raw(p),initial)
    })
    await t.test('C019 C021–024 C107–109 C112 · teclado y cancelación',async()=>{
      await click(p,active)
      await focused(p,cancel)
      assert.ok(await p('document.body.innerText.includes("personaje activo")'))
      await shot(p,'V04-enviar-activo',phone)
      await key(p,'Tab',9,8)
      await focused(p,confirm)
      await key(p,'Tab',9)
      await focused(p,cancel)
      await press(p)
      await focused(p,active)
      await key(p,'Enter',13)
      await focused(p,cancel)
      await key(p,'Enter',13)
      await focused(p,active)
      assert.ok(await p('document.querySelectorAll("[data-move]")[2].ariaLabel.includes("luz-02")'))
      await click(p,target)
      await focused(p,cancel)
      await shot(p,'V05-enviar-otro',desktop)
      // PF25: simular la continuación del clic sobre la acción ya pintada en producción.
      const point=await p(`(async()=>{
        const button=document.querySelector('[data-confirm]')
        button.scrollIntoView({block:'center',behavior:'instant'})
        await new Promise(requestAnimationFrame)
        const b=button.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
        if(document.elementFromPoint(x,y)!==button)throw Error('Destino incorrecto')
        return {x,y}
      })()`)
      for(const type of ['mousePressed','mouseReleased']){
        await p.command('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:2})
        assert.ok(await p('document.activeElement.matches("[data-cancel]")'))
      }
      await click(p,cancel)
      await focused(p,target)
      assert.deepEqual(await raw(p),initial)
    })
    await t.test('C016 C025 C032–034 C128 · envío sin conexión',async()=>{
      await p.command('Network.enable')
      await p.command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
      await click(p,target,true)
      await click(p,confirm,true)
      await visible(p,'[data-see]')
      await shot(p,'V13-enviado',tablet)
      const now=await raw(p)
      assert.equal(now.active,a.character.id)
      assert.deepEqual(now.rows.find(r=>r.character.id===now.active),a)
      assert.equal(now.rows.find(r=>r.character.id==='luz-02').revision,2)
      await click(p,'[data-see]')
      await visible(p,bin+'[data-restore]')
    })
    await t.test('C037–045 C110–111 · restauración de homónimo sin conexión',async()=>{
      await click(p,bin+'[data-restore]',true)
      await focused(p,'[data-restored=true]')
      assert.ok(await p('document.querySelector(".outcome[role=status]").innerText.includes("disponible")'))
      await shot(p,'V08-restaurado',desktop)
      await shot(p,'V14-restauracion',phone)
      const now=await raw(p)
      assert.equal(now.active,a.character.id)
      const restored=now.rows.find(r=>r.character.id==='luz-02')
      assert.equal(restored.revision,3)
      assert.equal(restored.deletedAt,null)
      assert.deepEqual(restored.character,initial.rows.find(r=>r.character.id==='luz-02').character)
      assert.equal(await p('document.querySelector("[data-delete]")'),null)
      await click(p,target)
      await click(p,confirm)
      await click(p,'[data-see]')
      await visible(p,bin+'[data-delete]')
    })
    await t.test('C007–009 C047–056 · consentimiento, foco y cancelación',async()=>{
      await add(p,a,[['Niebla','Niebla',date],['Arce','Arce',date]])
      await click(p,view)
      await click(p,view)
      await visible(p,'[data-id="Arce"]')
      const expected=(await raw(p)).rows.filter(r=>r.deletedAt).sort((a,b)=>Date.parse(b.deletedAt)-Date.parse(a.deletedAt)||a.character.id.localeCompare(b.character.id))
      assert.deepEqual(await p('[...document.querySelectorAll("article[data-id]")].map(n=>n.dataset.id)'),expected.map(r=>r.character.id))
      await shot(p,'V06-papelera',tablet)
      await click(p,bin+'[data-delete]')
      await focused(p,cancel)
      assert.ok(await p('document.querySelector(".trash-confirm").innerText.includes("luz-02") && document.body.innerText.includes("No podrás restaurarlo")'))
      await visible(p,'[data-confirm]:disabled')
      await shot(p,'V09-sin-marcar',phone)
      await click(p,check)
      await visible(p,'[data-confirm]:enabled')
      await p('document.querySelector("[data-confirm]").focus()')
      await key(p,'Enter',13)
      await visible(p,'[data-confirm]:enabled')
      await press(p)
      await focused(p,bin+'[data-delete]')
      await click(p,'[data-id="Niebla"] [data-delete]')
      await visible(p,'[data-confirm]:disabled')
      await click(p,cancel)
      await click(p,bin+'[data-delete]')
      await click(p,check)
      await shot(p,'V10-habilitada',desktop)
    })
    await t.test('C057–061 C128 · retirada individual sin conexión',async()=>{
      const before=await raw(p)
      await click(p,confirm,true)
      await visible(p,toast)
      await focused(p,'#selector-title')
      await shot(p,'V15-eliminado',tablet)
      const after=await raw(p)
      assert.equal(after.active,before.active)
      assert.deepEqual(after.rows,before.rows.filter(r=>r.character.id!=='luz-02'))
      assert.ok(after.keys.some(k=>k[0]==='retiredCharacterId' && k[1]==='luz-02'))
      assert.equal(await p('document.querySelector("[data-id=luz-02]")'),null)
      await p.command('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1})
    })
    await t.test('C013 C113–127 · tamaños, texto ampliado y desplazamiento',async()=>{
      await add(p,a,Array.from({length:24},(_,i)=>['abc'+i+'x'.repeat(90),'Éowyn & <Bruma> '+'L'.repeat(85)]))
      await click(p,view)
      await wait(p,'document.querySelectorAll("[data-move]").length===26')
      for(const zoom of [100,200]){
        await p('document.documentElement.style.fontSize="'+zoom+'%"')
        const orientations=[...sizes,...sizes.map(([w,h])=>[h,w])]
        for(const dims of orientations){
          await size(p,dims)
          await geometry(p);await contrast(p)
        }
        await click(p,active)
        await visible(p,confirm)
        for(const dims of orientations){await size(p,dims);await geometry(p);await contrast(p)}
        await click(p,cancel)
        await click(p,view)
        await visible(p,'[data-delete]')
        for(const dims of orientations){await size(p,dims);await geometry(p);await contrast(p)}
        await click(p,'[data-delete]')
        await visible(p,confirm)
        for(const dims of orientations){await size(p,dims);await geometry(p);await contrast(p)}
        await click(p,cancel)
        await click(p,view)
        await visible(p,active)
      }
      await p('document.documentElement.style.fontSize="100%"')
      await size(p,mini)
      await shot(p,'V01-lista-larga',mini)
    })
  })
  await session(dir,async tab=>{
    const p=await tab(url)
    await visible(p,trigger)
    const now=await raw(p)
    assert.equal(now.active,a.character.id)
    assert.ok(!now.rows.some(r=>r.character.id==='luz-02'))
    assert.equal(now.mark,'done')
  })
})

test('C002 C014 C017–020 C035–036 C039 C062–066 C095–096 · última ficha y reinicio',{timeout:90000},async t=>{
  const dir=profile(t),outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(dir,async tab=>{
    const p=await tab(url)
    await seed(p)
    await click(p,trigger)
    await click(p,active)
    await wait(p,'document.body.innerText.includes("último personaje")')
    await click(p,confirm)
    await wait(p,'document.body.innerText.includes("No hay personajes disponibles")')
    assert.equal((await raw(p)).active,null)
    await shot(p,'V11-sin-disponibles',phone)
  })
  await session(dir,async tab=>{
    const p=await tab(url)
    await click(p,view)
    await click(p,'[data-restore]')
    await focused(p,'[data-restored=true]')
    assert.equal((await raw(p)).active,null)
    await click(p,'[data-open]')
    await click(p,trigger)
    await click(p,active)
    await click(p,confirm)
    await click(p,'[data-see]')
    await click(p,'[data-delete]')
    await click(p,check)
    await click(p,confirm)
    await visible(p,toast)
    await click(p,view)
    await wait(p,'document.body.innerText.includes("también está vacía")')
    await shot(p,'V12-sin-fichas',mini)
  })
  await session(dir,async tab=>{
    const p=await tab(url)
    await wait(p,'document.body.innerText.includes("también está vacía")')
    const now=await raw(p)
    assert.deepEqual([now.rows.length,now.active,now.mark],[0,null,'done'])
    assert.equal(await p('document.querySelector("[data-demo]")'),null)
    await visible(p,'.create-entry')
  })
})
