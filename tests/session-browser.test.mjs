import { wololo } from '../src/fixtures/wololo.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { build, preview, createServer } from 'vite'
import { executable, profile, session } from './helpers/chrome.mjs'

async function dimensions(page, selector) {
  for(const [width,height] of [[360,800],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080]]){
    await page.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const bad=await page(`(()=>{
      const nodes=[...document.querySelectorAll('${selector}')]
      if(!nodes.length) return ['missing']
      const rects=nodes.map(n=>n.getBoundingClientRect())
      return nodes.filter((n,i)=>{
        const r=rects[i]
        return !r.width || r.left < -1 || r.right>innerWidth+1 ||
          n.scrollWidth>n.clientWidth+1 || n.scrollHeight>n.clientHeight+1 ||
          rects.some((b,j)=>j<i && r.left<b.right && b.left<r.right && r.top<b.bottom && b.top<r.bottom)
      }).map(n=>n.className||n.tagName)
    })()`)
    assert.deepEqual(bad,[],width+' '+selector+' '+bad)
  }
}

test('React StrictMode, dos pestañas, reinicio y transacciones reales', {timeout:120000}, async t=>{
  const bin = executable()
  const dir = profile(t)
  const server = await createServer({cacheDir:'node_modules/.vite-session-strict',server:{host:'127.0.0.1', port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url = new URL(server.resolvedUrls.local[0]).origin
  const ready = async (tab,first=false)=>{
    const page = await tab(url)
    await page(`window.until = async text=>{
      for(let i=0;i<300;i++){
        if(text==='new' && document.querySelector('.session-panel button'))return true
        if(document.querySelector('.save-status')?.textContent===text) return true
        await new Promise(resolve=>setTimeout(resolve,30))
      }
      throw Error(document.body.innerText)
    }; until('${first?'new':'Guardado'}')`)
    return page
  }
  const read = `import('/src/infrastructure/local/character-repository.ts').then(async m=>{
    const repo=m.createIndexedDbCharacterRepository()
    return [await repo.getActiveCharacterId(),await repo.list()]
  })`
  const click = `document.querySelector('[aria-label="Modificar Vida"] button').click()`
  let expected
  await session(dir,async tab=>{
    const a = await ready(tab,true)
    await dimensions(a,'.session-panel button')
    assert.deepEqual(await a(read),[null,[]])
    const b = await ready(tab,true)
    assert.deepEqual(await b(read),[null,[]])
    await Promise.all([a,b].map(page=>page(`const btn=document.querySelector('[data-demo]')
      btn.click();btn.click();until('Guardado')`)))
    const [id,records] = await a(read)
    assert.deepEqual(records[0].character,{...wololo,id})
    assert.notEqual(id,'wololo')
    assert.equal(records.length,1)
    assert.equal(records[0].character.id,id)
    assert.equal(records[0].revision,1)
    await a(click+"; window.dispatchEvent(new Event('pagehide')); Promise.resolve().then(()=>until('Guardado'))")
    expected = await a(read)
    assert.equal(expected[1][0].revision,2)
    assert.equal(expected[1][0].character.resources.health.current,34)
    await b(click+"; until('Conflicto de sesión')")
    assert.deepEqual(await b(read),expected)
    await dimensions(b,'.app-title,.character-name,.session-panel button,nav button')
    await b(`document.querySelector('.session-panel button').click()
      window.confirm=()=>false
      document.querySelector('.session-panel button:last-child').click()`)
    assert.equal(await b("document.querySelector('.save-status').textContent"),'Conflicto de sesión')
    await b(`window.confirm=()=>true
      document.querySelector('.session-panel button:last-child').click(); until('Guardado')`)
    assert.deepEqual(await b(read),expected)
    const act=async code=>b(code+"; new Promise(r=>setTimeout(r,40))")
    await act(`document.querySelector('[aria-label="Modificar Maná"] button').click()`)
    const nav=async i=>{
      await act('document.querySelectorAll("nav button")['+i+'].click()')
      assert.equal(await b('document.querySelectorAll("nav button")['+i+'].classList.contains("active")'),true)
    }
    await nav(1)
    await nav(3)
    await nav(2)
    await act(`document.querySelector('.equipment-controls button:nth-child(3)').click()
    `)
    await b("until('Guardado')")
    await act("document.querySelector('.add-item-button').click()")
    await act(`const field=document.querySelector('dialog input[type=text]')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,'Prueba')
      field.dispatchEvent(new Event('input',{bubbles:true}))`)
    const confirmItem=async()=>{
      await act("document.querySelector('dialog button[type=submit]').click()")
      await b("until('Guardado')")
    }
    await confirmItem()
    for(const action of ['Incrementar','Equipar','Liberar']){
      await act(`document.querySelector('[aria-label^="${action} Prueba ·"]').click()`)
      await confirmItem()
      const item=(await b(read))[1][0].character.inventory.find(x=>x.name==='Prueba')
      assert.equal(item.quantity,2)
      assert.equal(item.equippedQuantity,action==='Equipar'?1:0)
    }
    await nav(0)
    expected=await b(read)
    const c=expected[1][0].character
    assert.equal(c.resources.mana.current,12)
    assert.equal(c.equipment.armor[0].durability,wololo.equipment.armor[0].durability+1)
    await b(`import('/src/infrastructure/local/character-repository.ts').then(async m=>{
      const repo=m.createIndexedDbCharacterRepository()
      const [r]=await repo.list()
      await repo.save({...r.character,identity:{...r.character.identity,name:'W'.repeat(90)}},r.revision)
      window.dispatchEvent(new Event('pageshow'))
    })`)
    await b(`(async()=>{for(let i=0;i<100;i++){
      if(document.querySelector('.character-name').textContent.startsWith('WWW'))return true
      await new Promise(r=>setTimeout(r,30))
    }throw Error('pageshow')})()`)
    await dimensions(b,'.app-title,.character-name,nav button')
    expected=await b(read)
    await b.command('Page.reload')
    await new Promise(r=>setTimeout(r,1000))
    assert.equal(await b(`!!document.querySelector('[aria-label^="Maná: 12 "]')`),true)
  },bin)
  await session(dir,async tab=>{
    const page = await ready(tab)
    assert.deepEqual(await page(read),expected)
    assert.equal(await page(`!!document.querySelector('[aria-label^="Vida: 34 "]')`),true)
    assert.equal(await page(`document.querySelectorAll('nav button').length`),4)
    assert.equal(await page(`import('/src/infrastructure/local/character-repository.ts').then(async m=>{
      const seed=()=>({id:'invalido'})
      const original=(await m.createIndexedDbCharacterRepository().list())[0].character
      const fresh=()=>({...original,id:crypto.randomUUID()})
      const name=crypto.randomUUID()
      const repo=m.createIndexedDbCharacterRepository(name)
      try { await m.loadSession(seed,name); return false } catch(e){if(e.code!=='INVALID_DATA') throw e}
      if((await repo.list()).length || await repo.getActiveCharacterId()) return false
      const [x,y]=await Promise.all([m.loadSession(fresh,name),m.loadSession(fresh,name)])
      if(x.character.id!==y.character.id || (await repo.list()).length!==1) return false
      await repo.setActiveCharacterId(null)
      try {await m.saveSession(x.character,1,name);return false} catch(e){if(e.code!=='INVALID_STATE') throw e}
      await repo.moveToTrash(x.character.id,1)
      if(await m.loadSession(fresh,name)) return false
      await repo.deletePermanently(x.character.id,2)
      if(await m.loadSession(fresh,name)) return false
      const v1=crypto.randomUUID()
      await new Promise((resolve,reject)=>{
        const req=indexedDB.open(v1,1)
        req.onupgradeneeded=()=>{
          req.result.createObjectStore('characters',{keyPath:'character.id'})
          req.result.createObjectStore('settings')
        }
        req.onsuccess=()=>{req.result.close();resolve()}
        req.onerror=()=>reject(req.error)
      })
      if(await m.loadSession(fresh,v1)!==null)return false
      const broken=crypto.randomUUID()
      if(await m.loadSession(undefined,broken)!=='new')return false
      const put=IDBObjectStore.prototype.put
      try {
        IDBObjectStore.prototype.put=function(...args){
          if(args[1]==='firstInstall')throw Error('abortar tras add')
          return put.apply(this,args)
        }
        await m.loadSession(fresh,broken)
        return false
      }catch(e){if(e.code!=='STORAGE_ERROR')throw e}
      finally{IDBObjectStore.prototype.put=put}
      const rollback=m.createIndexedDbCharacterRepository(broken)
      if((await rollback.list()).length || await rollback.getActiveCharacterId() ||
        await m.loadSession(undefined,broken)!=='new')return false
      const legacy=crypto.randomUUID()
      await m.createIndexedDbCharacterRepository(legacy).list()
      return (await m.loadSession(fresh,legacy))===null
    })`),true)
  },bin)
})

test('Producción, cierre sin aceptar y error de lectura', {timeout:90000}, async t=>{
  const bin=executable()
  const dir=profile(t)
  const outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  const waitFor=selector=>`(async()=>{for(let i=0;i<200;i++){
    if(document.querySelector('${selector}'))return true
    await new Promise(r=>setTimeout(r,40))
  }throw Error(document.body.innerText)})()`
  await session(dir,async tab=>{
    const p=await tab(url)
    await p(waitFor('main button'))
    assert.match(await p('document.body.innerText'),/Comenzar/)
  },bin)
  await session(dir,async tab=>{
    const p=await tab(url)
    await p(waitFor('main button'))
    assert.match(await p('document.body.innerText'),/Comenzar/)
    await p("document.querySelector('[data-demo]').click()")
    await p(waitFor('.save-status'))
    await p(`new Promise(resolve=>{
      const req=indexedDB.open('uroboros-character')
      req.onsuccess=()=>{
        const tx=req.result.transaction('settings','readwrite')
        tx.objectStore('settings').put(42,'activeCharacterId')
        tx.oncomplete=()=>{req.result.close();resolve()}
      }
    })`)
    const q=await tab(url)
    await q(waitFor('main h1'))
    await q(`(async()=>{for(let i=0;i<100;i++){
      if(document.body.innerText.includes('válidos'))return true
      await new Promise(r=>setTimeout(r,40))
    }throw Error(document.body.innerText)})()`)
    // T08.D permite únicamente consultar el diagnóstico ante una selección ilegible.
    assert.deepEqual(await q("Array.from(document.querySelectorAll('button'), b => b.textContent)"),
      ['Revisar datos locales'])
    await dimensions(q,'main.session-panel')
    await p(`IDBFactory.prototype.open=()=>{throw new Error('almacenamiento no disponible')}
      window.dispatchEvent(new Event('pageshow'))`)
    await p(waitFor('[role=alert] button'))
    assert.equal(await p("document.querySelector('[role=alert] button').textContent"),'Reintentar')
    await dimensions(p,'[role=alert] button')
  },bin)
})
