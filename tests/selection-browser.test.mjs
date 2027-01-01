import test from 'node:test'
import assert from 'node:assert/strict'
import {build, preview} from 'vite'
import {executable, profile, session, origin} from './helpers/chrome.mjs'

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

test('Producción · selector, teclado, seis tamaños, A-B-A y reinicio', {timeout:120000},async t=>{
  const bin=executable(), dir=profile(t), outDir=profile(t)
  await build({build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  let expected
  await session(dir,async tab=>{
    const seed=await tab(url)
    await wait(seed,"document.querySelector('.session-panel button')")
    // C3 01–07. Entrar y cancelar no cambia la selección ni crea fichas.
    async function roundTrip(page) {
      const before=await page(read)
      await page("document.querySelector('.create-entry').click()")
      await wait(page,"document.querySelector('.cw-choices')")
      await page("document.querySelector('.cw header button').click()")
      await wait(page,"document.querySelector('.create-entry')")
      assert.deepEqual(await page(read),before)
    }
    assert.equal((await seed(read))[1].length,0)
    await roundTrip(seed)
    await seed("document.querySelector('[data-demo]').click()")
    await wait(seed,"document.querySelector('.save-status')")
    const [id]=await seed(read)
    await seed(`new Promise((resolve,reject)=>{
      const req=indexedDB.open('uroboros-character')
      req.onsuccess=()=>{
        const db=req.result
        const tx=db.transaction(['characters','settings'],'readwrite')
        tx.objectStore('settings').delete('activeCharacterId')
        const store=tx.objectStore('characters')
        const first=store.getAll()
        first.onsuccess=()=>{
          for(let i=0;i<20;i++){
            const row=structuredClone(first.result[0])
            row.character.id='test-'+i
            row.character.identity.name=i?'W'.repeat(100):'Beta'
            row.character.resources.mana.current=2
            row.character.inventory=[]
            row.character.equipment.armor[0].durability=1
            if(i===19)row.deletedAt=row.updatedAt
            store.add(row)
          }
        }
        tx.oncomplete=()=>{db.close();resolve(true)}
        tx.onabort=()=>reject(tx.error)
      }
    })`)
    const p=await tab(url)
    const ready="document.querySelectorAll('.cards button').length===20"
    const open="document.querySelector('.selector-trigger').click()"
    const pick=name=>p(`[...document.querySelectorAll('.cards button')].find(x=>x.querySelector('strong').textContent===${JSON.stringify(name)}).click()`)
    const shown=name=>wait(p,`!document.querySelector('dialog') && document.querySelector('.selector-trigger')?.textContent.includes('${name}')`)
    await wait(p,ready)
    await roundTrip(p)
    await wait(p,ready)
    const before=(await p(read))[1]
    const name=before.find(r=>r.character.id===id).character.identity.name
    await pick(name)
    await shown(name)
    await p("document.querySelector('.selector-trigger').focus();"+open)
    await wait(p,ready)
    assert.equal(await p("document.activeElement===document.querySelector('dialog header button')"),true)
    await roundTrip(p)
    await wait(p,ready)
    assert.equal(await p("document.activeElement===document.querySelector('dialog .create-entry')"),true)
    for(const [width,height] of [[360,800],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080]]){
      await p.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
      assert.equal(await p(`(()=>{
        const cards=document.querySelector('.cards')
        return cards.scrollHeight>cards.clientHeight && document.querySelector('.cards button').ariaCurrent==='true' &&
          [...document.querySelectorAll('dialog,.cards,.cards button,header button,.save-status,nav button')].every(n=>{
            const r=n.getBoundingClientRect()
            return r.width>0 && r.left>=-1 && r.right<=innerWidth+1 && n.scrollWidth<=n.clientWidth+1
          })
      })()`),true,String(width))
    }
    for(const type of ['keyDown','keyUp'])await p.command('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await shown(name)
    assert.equal(await p("document.activeElement.matches('.selector-trigger')"),true)
    assert.deepEqual(await p(read),[id,before])
    await p(`document.querySelector('[aria-label="Modificar Vida"] button').click();`+open)
    await wait(p,ready)
    await pick('Beta')
    await shown('Beta')
    const [active,after]=await p(read)
    assert.equal(active,'test-0')
    assert.deepEqual(after.filter(r=>r.character.id!==id),before.filter(r=>r.character.id!==id))
    const a=after.find(r=>r.character.id===id)
    assert.equal(a.revision,2)
    assert.equal(a.character.resources.health.current,34)
    await p(open)
    await wait(p,ready)
    await pick(name)
    await shown(name)
    expected=[id,after]
    assert.deepEqual(await p(read),expected)
  },bin)
  await session(dir,async tab=>{
    const p=await tab(url)
    await wait(p,"document.querySelector('.save-status')")
    assert.deepEqual(await p(read),expected)
  },bin)
})

test('IndexedDB · origen obsoleto, retirada, corrupción y confirmación de destino',async t=>{
  const bin=executable(), url=await origin(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    assert.deepEqual(await p(`(async()=>{
      const m=await import('/src/infrastructure/local/character-repository.ts')
      const {wololo}=await import('/src/fixtures/wololo.ts')
      const repo=m.createIndexedDbCharacterRepository()
      const a=await repo.save({...wololo,id:'A'},null)
      const b=await repo.save({...wololo,id:'B'},null)
      await repo.save({...wololo,id:'C'},null)
      const results=[]
      const attempt=async promise=>{
        try {await promise;results.push('unexpected')}
        catch(e){results.push(e.code)}
        results.push(await repo.getActiveCharacterId())
      }
      await repo.setActiveCharacterId('C')
      await attempt(m.selectSession(a,'B'))
      await attempt(m.selectSession(undefined,'B'))
      await repo.setActiveCharacterId('A')
      const fresh=await repo.save(a.character,1)
      await attempt(m.selectSession(a,'B'))
      const trash=await repo.moveToTrash('B',1)
      await attempt(m.selectSession(fresh,'B'))
      await repo.deletePermanently('B',trash.revision)
      await attempt(m.selectSession(fresh,'B'))
      const c=await repo.save({...b.character,id:'C'},1)
      const chosen=await m.selectSession(fresh,'C')
      results.push(JSON.stringify(c)===JSON.stringify(chosen))
      async function change(store,modify){
        await new Promise((resolve,reject)=>{
          const req=indexedDB.open('uroboros-character')
          req.onsuccess=()=>{
            const db=req.result
            const tx=db.transaction(store,'readwrite')
            modify(tx.objectStore(store))
            tx.oncomplete=()=>{db.close();resolve()}
            tx.onabort=()=>reject(tx.error)
          }
        })
      }
      await change('settings',s=>s.put('missing','activeCharacterId'))
      results.push((await m.selectSession(undefined,'A')).revision)
      await change('characters',s=>s.put({...c,revision:-1}))
      await attempt(m.selectSession(fresh,'C'))
      await attempt(repo.list())
      await attempt(repo.getById('C'))
      return results
    })()`),['INVALID_STATE','C','INVALID_STATE','C','REVISION_CONFLICT','A',
      'INVALID_STATE','A','NOT_FOUND','A',true,2,'INVALID_DATA','A','INVALID_DATA','A','INVALID_DATA','A'])
  },bin)
})

// Se controla la entrega del evento de apertura, nunca el tiempo de la transacción.
const holdOpen = `window.gate=Promise.withResolvers()
  window.openCount=0
  window.originalOpen=IDBFactory.prototype.open
  IDBFactory.prototype.open=function(...args){
    openCount++
    const request=originalOpen.apply(this,args)
    request.addEventListener('success',event=>{
      event.stopImmediatePropagation()
      gate.promise.then(()=>request.onsuccess())
    },{once:true})
    return request
  }`
const release = 'IDBFactory.prototype.open=originalOpen;gate.resolve()'
const failOpen = `window.originalOpen=IDBFactory.prototype.open
  IDBFactory.prototype.open=()=>{throw Error('fallo controlado')}`
const trigger = "document.querySelector('.selector-trigger')"
const openList = async p=>{
  await p(trigger+'.click()')
  await wait(p,"document.querySelectorAll('dialog .cards button').length===3")
}
const shown = (p,name)=>wait(p,`!document.querySelector('dialog') && ${trigger}?.textContent.includes('${name}')`)
const chooseCard = name=>`[...document.querySelectorAll('.cards button')].find(x=>x.querySelector('strong').textContent==='${name}').click()`
const conflict = p=>wait(p,"document.querySelector('.save-status')?.textContent==='Conflicto de sesión'")
const reloadStored = "document.querySelector('.session-panel button:last-child').click()"

async function browserFixture(t,work){
  const bin=executable()
  const {createServer}=await import('vite')
  const server=await createServer({server:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const a=await tab(url)
    await wait(a,"document.querySelector('.session-panel button')")
    await a("document.querySelector('[data-demo]').click()")
    await shown(a,'Wololo')
    await a(`import('/src/infrastructure/local/character-repository.ts').then(async m=>{
      window.repo=m.createIndexedDbCharacterRepository()
      const [a]=await repo.list()
      for(const id of ['Beta','Cora']){
        const c=structuredClone(a.character)
        c.id=c.identity.name=id
        c.resources.health.current=12
        await repo.save(c,null)
      }
    })`)
    await work(a,()=>tab(url))
  },bin)
}

test('A-03 · dos pestañas, selección externa limpia y pendiente, recuperación huérfana',
  {timeout:90000},async t=>browserFixture(t,async(a,newTab)=>{
    const b=await newTab()
    await shown(b,'Wololo')
    const [id,records]=await a(read)
    await openList(b)
    await b(holdOpen+`;const buttons=[...document.querySelectorAll('.cards button')]
      const beta=buttons.find(n=>n.innerText.includes('Beta'))
      beta.click(); beta.click(); buttons.find(n=>n.innerText.includes('Cora')).click()`)
    await wait(b,'openCount===1')
    assert.equal(await b("document.querySelectorAll('dialog button:enabled').length"),0)
    await b(release)
    await shown(b,'Beta')
    assert.deepEqual(await a(read),['Beta',records])
    const resume="window.dispatchEvent(new Event('pageshow'))"
    await a(resume)
    await conflict(a)
    await a(reloadStored)
    await shown(a,'Beta')
    await openList(b)
    await b(chooseCard('Wololo'))
    await shown(b,'Wololo')
    await a(`document.querySelector('[aria-label="Modificar Vida"] button').click();`+resume)
    await conflict(a)
    assert.deepEqual(await b(read),[id,records])
    await a('window.confirm=()=>false;'+reloadStored)
    await conflict(a)
    await a(`new Promise(resolve=>{
      const req=indexedDB.open('uroboros-character')
      req.onsuccess=()=>{
        const tx=req.result.transaction('settings','readwrite')
        tx.objectStore('settings').put('missing','activeCharacterId')
        tx.oncomplete=()=>{req.result.close();resolve(true)}
      }
    })`)
    await a(failOpen+';window.confirm=()=>true;'+reloadStored)
    await wait(a,"document.querySelector('[role=alert] button')?.textContent==='Reintentar'")
    await a("IDBFactory.prototype.open=originalOpen;document.querySelector('[role=alert] button').click()")
    await wait(a,"document.querySelectorAll('section.selector .cards button').length===3")
    await a(chooseCard('Cora'))
    await shown(a,'Cora')
    assert.deepEqual(await b(read),['Cora',records])
  }))

async function layout(p,state){
  for(const [width,height] of [[360,800],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080],[568,320]]){
    await p.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
    const bad=await p(`(()=>{
      const root=document.querySelector('.selector')||document.querySelector('main.session-panel')
      const nodes=[...root.children].filter(n=>n.offsetHeight)
      const failures=[]
      for(const [i,n] of nodes.entries()){
        const rect=n.getBoundingClientRect()
        if(n.scrollWidth>n.clientWidth+1 || rect.left<0 || rect.right>innerWidth+1 ||
          (i && nodes[i-1].getBoundingClientRect().bottom>rect.top+1))failures.push(n.tagName)
      }
      for(const b of root.querySelectorAll('button')){
        b.scrollIntoView({block:'nearest'})
        const r=b.getBoundingClientRect()
        if(!r.height || r.top< -1 || r.bottom>innerHeight+1 || b.scrollWidth>b.clientWidth+1)failures.push(b.innerText)
      }
      return failures
    })()`)
    assert.deepEqual(bad,[],state+' '+width+' '+bad)
  }
}

test('A-04/A-05 · carga, errores, foco, teclado y selector integrado', {timeout:90000},
  async t=>browserFixture(t,async(p,newTab)=>{
    await p(failOpen+';'+trigger+'.click()')
    await wait(p,"document.querySelector('dialog [role=alert]')")
    await layout(p,'error de listado')
    await p("IDBFactory.prototype.open=originalOpen;document.querySelector('dialog > button').click()")
    await wait(p,"document.querySelectorAll('.cards button').length===3")
    await p(failOpen.replace("throw Error", "IDBFactory.prototype.open=originalOpen;throw Error")+';'+chooseCard('Beta'))
    await wait(p,"document.querySelector('dialog [role=alert]')")
    await wait(p,"document.querySelectorAll('dialog .cards button').length===3")
    await layout(p,'error de selección')
    await p("IDBFactory.prototype.open=originalOpen;document.querySelector('dialog header button').click()")
    await shown(p,'Wololo')
    await openList(p)
    const key=async(key,code)=>{
      // Chromium genera la activación del botón al recibir el carácter de Enter.
      for(const type of ['keyDown','keyUp'])await p.command('Input.dispatchKeyEvent',{
        type,key,code:key,windowsVirtualKeyCode:code,
        ...(type==='keyDown' && key==='Enter'?{text:'\r',unmodifiedText:'\r'}:{})
      })
    }
    await key('Tab',9)
    assert.equal(await p("document.activeElement.getAttribute('aria-current')"),'true')
    await key('Tab',9)
    // La acción de envío del activo precede ahora a la segunda apertura.
    assert.equal(await p("document.activeElement.matches('[data-move]') && document.activeElement.dataset.id===document.querySelector('[aria-current=true][data-open]').dataset.id"),true)
    await key('Tab',9)
    const target=await p("document.activeElement.querySelector('strong').textContent")
    await p(holdOpen+';true')
    await key('Enter',13)
    await wait(p,"document.body.innerText.includes('Cambiando de personaje')")
    await layout(p,'transición')
    await p(release)
    await shown(p,target)
    assert.equal(await p("document.activeElement.matches('.selector-trigger')"),true)
    await p('repo.setActiveCharacterId(null)')
    const q=await newTab()
    await wait(q,"document.querySelectorAll('section.selector .cards button').length===3")
    await layout(q,'integrado')
    await q(holdOpen+";document.querySelector('section.selector > button').click()")
    await wait(q,"document.body.innerText.includes('Cargando')")
    assert.equal(await q("document.querySelectorAll('button').length"),0)
    await layout(q,'recuperación')
    await q(release)
    await wait(q,"document.querySelectorAll('.cards button').length===3")
    await p('repo.list().then(rows=>Promise.all(rows.map(r=>repo.moveToTrash(r.character.id,r.revision)))).then(()=>true)')
    await q("document.querySelector('section.selector > button').click()")
    await wait(q,"document.body.innerText.includes('No hay personajes')")
    await layout(q,'vacío')
    assert.equal(await p("repo.list('trash').then(rows=>rows.length)"),3)
  }))
