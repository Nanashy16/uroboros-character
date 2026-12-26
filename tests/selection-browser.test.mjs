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
    await seed("document.querySelector('main button').click()")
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
    const before=(await p(read))[1]
    const name=before.find(r=>r.character.id===id).character.identity.name
    await pick(name)
    await shown(name)
    await p("document.querySelector('.selector-trigger').focus();"+open)
    await wait(p,ready)
    assert.equal(await p("document.activeElement===document.querySelector('dialog header button')"),true)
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
    assert.equal(a.character.resources.health.current,30)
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
