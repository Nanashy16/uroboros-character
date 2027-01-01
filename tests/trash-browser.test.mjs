import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {profile,session} from './helpers/chrome.mjs'
import {wait,visible,click,key,shot,seed,raw,add} from './helpers/trash-ui.mjs'
import {productionKey} from '../src/application/creation/coordinator.ts'
import {startAttempt} from '../src/application/creation/temporary.ts'

const phone=[390,844],desktop=[1366,768]
const open='.selector-trigger',move='[data-move]',other='[data-move][data-id="B"]'
const confirm='[data-confirm]',retry='[data-check]',view='[data-view]'
const text=(p,str)=>wait(p,'document.body.innerText.includes('+JSON.stringify(str)+')')
const edit='document.querySelector(\'[aria-label="Modificar Vida"] button\').click()'

// Solo en este servidor Vite. El puerto real conserva la transacción y se
// controlan la entrega de su respuesta, el guardado y la lectura posterior.
const faults={
  name:'pruebas-papelera',enforce:'pre',
  transform(code,id){
    if(!id.endsWith('/infrastructure/local/character-repository.ts'))return
    return code.replace('export function localTrash(', 'function nativeTrash(')
      .replace('export function saveSession(', 'function nativeSave(')+`
      export async function saveSession(...args){
        if(window.failSave) throw {code:'STORAGE_ERROR'}
        if(window.saveGate) await window.saveGate.promise
        return nativeSave(...args)
      }
      export function localTrash(...args){
        const port=nativeTrash(...args)
        return {
          async inspect(id){
            if(window.inspectGate)await window.inspectGate.promise
            if(window.failInspect)throw Error('consulta simulada')
            if(window.badTarget)return {active:null,target:{state:window.badTarget,record:null}}
            return port.inspect(id)
          },
          async commit(command){
            window.commits=(window.commits||0)+1
            if(window.commitGate)await window.commitGate.promise
            if(window.fault==='abort')return {status:'aborted',error:{code:'STORAGE_ERROR'}}
            if(window.fault==='before')throw Error('antes')
            const result=await port.commit(command)
            if(window.fault==='read'||window.fault==='after')window.failInspect=true
            if(window.fault==='after')throw Error('después')
            return result
          }
        }
      }`
  },
}

test('C · integración de desarrollo con StrictMode',{timeout:150000},async t=>{
  const server=await createServer({cacheDir:profile(t),plugins:[faults],server:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url=new URL(server.resolvedUrls.local[0]).origin
  const scenario=(label,fn)=>t.test(label,async q=>{
    await session(profile(q),async tab=>{
      const p=await tab(url)
      const a=await seed(p)
      await p(`import('/src/infrastructure/local/character-repository.ts').then(api=>{window.repo=api.createIndexedDbCharacterRepository()})`)
      await fn(p,a,()=>tab(url))
    })
  })

  for(const fault of ['read','after','before','abort']){
    await scenario('C073–081 C089–091 C093–094 · recuperación '+fault,async(p,a)=>{
      await p('window.fault="'+fault+'"')
      await click(p,open)
      await click(p,move)
      await click(p,confirm,true)
      if(fault==='before'||fault==='abort'){
        await text(p,fault==='before'?'estado anterior':'interrumpió')
        assert.deepEqual((await raw(p)).rows,[a])
      }else{
        await visible(p,retry)
        await shot(p,fault==='read'?'V19-confirmada':'V18-incierta',fault==='read'?desktop:phone)
        assert.equal(await p('!!document.querySelector(".selector-trigger")'),fault==='after')
        await visible(p,'dialog[open] [data-check]')
        assert.equal((await raw(p)).active,null)
        assert.equal((await raw(p)).rows[0].revision,2)
        await key(p,'Escape',27)
        await visible(p,'dialog[open] [data-check]')
        await click(p,retry)
        await text(p,fault==='read'?'se ha guardado':'No podemos confirmar')
        await p('window.failInspect=false;window.badTarget="missing"')
        await click(p,retry)
        await text(p,'no consta su retirada')
        await p('window.badTarget="collision"')
        await click(p,retry)
        await text(p,'incoherentes')
        await p('window.badTarget=null;window.dispatchEvent(new Event("pageshow"))')
        await click(p,retry,true)
        await text(p,'No hay personajes disponibles')
        await text(p,fault==='read'?'se ha enviado':'No se puede determinar')
        await click(p,view)
        await visible(p,'[data-restore]')
      }
      assert.equal(await p('window.commits'),1)
    })
  }

  await scenario('C027–029 · guardado previo en vuelo',async p=>{
    await p('window.saveGate=Promise.withResolvers();'+edit+';window.dispatchEvent(new Event("pagehide"))')
    await text(p,'Guardando')
    await click(p,open)
    await click(p,move)
    await text(p,'comprobando la ficha')
    assert.equal(await p('window.commits||0'),0)
    await p('saveGate.resolve()')
    await text(p,'Revisión 2')
    await click(p,confirm)
    await visible(p,'[data-see]')
    const {rows:[r]}=await raw(p)
    assert.equal(r.revision,3)
    assert.equal(r.character.resources.health.current,34)
  })
  await scenario('C030–031 · error de guardado y conservación local',async(p,a)=>{
    await p('window.failSave=true;'+edit+';document.querySelector(".selector-trigger").click()')
    await click(p,move)
    await text(p,'Edición pausada')
    await shot(p,'V16-guardado',desktop)
    assert.equal(await p('window.commits||0'),0)
    assert.deepEqual((await raw(p)).rows,[a])
    await p('window.failSave=false')
    await click(p,'.session-panel button')
    await text(p,'Guardado')
    assert.equal((await raw(p)).rows[0].character.resources.health.current,34)
  })

  await scenario('C072 C084 C088 · rechazo real al cambiar la selección',async(p,a,tab)=>{
    await add(p,a,[['B','Otra ficha']])
    const q=await tab()
    await visible(q,open)
    await p.command('Page.bringToFront')
    await p('window.commitGate=Promise.withResolvers();true')
    await click(p,open)
    await click(p,other)
    await click(p,confirm)
    await wait(p,'window.commits===1')
    await raw(q,'s.put("B","activeCharacterId");')
    await p('window.dispatchEvent(new Event("pageshow"));commitGate.resolve()')
    await text(p,'Conflicto de sesión')
    await shot(p,'V17-conflicto',phone)
    assert.equal((await raw(q)).active,'B')
    assert.equal(await p('document.querySelector(".selector-trigger").disabled'),true)
    await click(p,'.session-panel button:last-child')
    await wait(p,'document.querySelector(".selector-trigger")?.textContent.includes("Otra ficha")')
  })

  await scenario('C046 C082–087 · cambios externos de objetivo y de origen',async(p,a)=>{
    await add(p,a,[['B','Otra ficha'],['C','Sombra',a.createdAt],['D','Luna',a.createdAt]])
    await click(p,open)
    await click(p,other)
    await p('repo.getById("B").then(r=>repo.save({...r.character,money:1},1))')
    await click(p,confirm)
    await text(p,'ha cambiado')
    assert.equal(await p('window.commits||0'),0)
    await click(p,view)
    await visible(p,'[data-id=C] [data-restore]')
    await p('repo.restore("C",1)')
    await click(p,'[data-id=C] [data-restore]')
    await text(p,'ha cambiado')
    await click(p,'[data-id=D] [data-delete]')
    await p('repo.deletePermanently("D",1)')
    await click(p,'input[type=checkbox]')
    await click(p,confirm)
    await text(p,'ha cambiado')
    await click(p,view)
    await click(p,other)
    await p('repo.list().then(xs=>repo.save({...xs.find(x=>x.character.id!=="B" && x.character.id!=="C").character,money:2},1))')
    await click(p,confirm)
    await text(p,'Conflicto de sesión')
    assert.equal(await p('window.commits||0'),0)
  })

  await scenario('C088 C092 · confirmar mientras resume comprueba la intención',async p=>{
    await click(p,open)
    await click(p,move)
    await visible(p,confirm)
    await p('window.inspectGate=Promise.withResolvers();window.dispatchEvent(new Event("pageshow"))')
    await click(p,confirm)
    await text(p,'otra operación en curso')
    await p('inspectGate.resolve();window.inspectGate=null')
    await click(p,move)
    await visible(p,confirm)
    assert.equal(await p('window.commits||0'),0)
  })

  await scenario('C067–068 · selección huérfana y recuperación sin escritura automática',async(p,a,tab)=>{
    await raw(p,'s.put("huérfano","activeCharacterId");')
    const q=await tab()
    await text(q,'selección ha cambiado')
    await visible(q,'section.selector [data-open]')
    assert.equal((await raw(q)).active,'huérfano')
    await click(q,'[data-open]')
    await visible(q,open)
    assert.equal((await raw(q)).active,a.character.id)
  })

  await scenario('C067 · selección malformada y nueva consulta',async(p,a,tab)=>{
    await raw(p,'s.put(false,"activeCharacterId");')
    const q=await tab()
    await text(q,'datos no son válidos')
    assert.equal((await raw(q)).active,false)
    await raw(p,'s.put('+JSON.stringify(a.character.id)+',"activeCharacterId");')
    // T08.D permite únicamente consultar el diagnóstico ante una selección ilegible.
    assert.deepEqual(await q("Array.from(document.querySelectorAll('button'), b => b.textContent)"),
      ['Revisar datos locales'])
    await q.command('Page.reload')
    await new Promise(resolve=>setTimeout(resolve,250))
    await visible(q,open)
  })

  await scenario('C087 · retirada en otra pestaña durante restauración',async(p,a,tab)=>{
    await add(p,a,[['B','Otra ficha',a.createdAt]])
    const q=await tab()
    await visible(q,open)
    await p.command('Page.bringToFront')
    await p('window.commitGate=Promise.withResolvers();true')
    await click(p,open)
    await click(p,view)
    await click(p,'[data-restore]')
    await wait(p,'window.commits===1')
    await q(`import('/src/infrastructure/local/character-repository.ts').then(api=>
      api.localTrash().commit({operation:'delete',id:'B',revision:1,active:{id:${JSON.stringify(a.character.id)},revision:1}}))`)
    await p('commitGate.resolve()')
    await text(p,'No se encuentra la ficha')
    const after=await raw(p)
    assert.deepEqual(after.rows,[a])
    assert.equal(after.active,a.character.id)
    assert.equal(await p('window.commits'),1)
  })

  await scenario('C069–071 C092 · lectura dañada, fuera de orden y reintento',async(p,a)=>{
    await p(`window.original=IDBFactory.prototype.open
      IDBFactory.prototype.open=function(){throw Error('lectura')}`)
    await click(p,open)
    await visible(p,'.selector [role=alert]')
    assert.ok(!await p('document.body.innerText.includes("No hay personajes")'))
    await click(p,view)
    await visible(p,'.selector [role=alert]')
    assert.ok(!await p('document.body.innerText.includes("papelera está vacía")'))
    await p('IDBFactory.prototype.open=original')
    await raw(p,'c.put({character:{id:"bad"}});')
    await click(p,'.selector > button')
    await text(p,'datos dañados')
    await raw(p,'c.delete("bad");')
    await p(`IDBFactory.prototype.open=function(...args){
      IDBFactory.prototype.open=original
      const req=original.apply(this,args)
      req.addEventListener('success',e=>{e.stopImmediatePropagation();window.release=()=>req.onsuccess(e)})
      return req
    }`)
    await click(p,'.selector > button')
    await wait(p,'!!window.release')
    await click(p,view)
    await visible(p,move)
    await p('release()')
    await new Promise(resolve=>setTimeout(resolve,80))
    assert.deepEqual((await raw(p)).rows,[a])
    assert.equal(await p('document.querySelectorAll("[data-move]").length'),1)
  })

  await scenario('C097–101 C106 · borrador, alta incierta y almacenamiento inaccesible',async(p,a)=>{
    const origin={kind:'selected',id:a.character.id,revision:1}
    const attempt=startAttempt('transcription',origin)
    const put=value=>p('sessionStorage.setItem('+JSON.stringify(productionKey)+','+JSON.stringify(JSON.stringify(value))+')')
    const get=()=>p('sessionStorage.getItem('+JSON.stringify(productionKey)+')')
    await put({...attempt,uncertain:true})
    await click(p,open)
    await click(p,move)
    await text(p,'Comprueba primero')
    await put(attempt)
    await p('window.oldGet=Storage.prototype.getItem;Storage.prototype.getItem=()=>{throw Error()}')
    await click(p,move)
    await text(p,'acceso al almacenamiento')
    await p('Storage.prototype.getItem=oldGet')
    await click(p,move)
    await text(p,'borrador vinculado')
    await click(p,confirm)
    await click(p,'[data-see]')
    await click(p,'[data-restore]')
    await visible(p,'[data-restored=true]')
    assert.equal(await get(),JSON.stringify(attempt))
    await click(p,'[data-open]')
    await click(p,open)
    await click(p,'.create-entry')
    await text(p,'contexto de la sesión ha cambiado')
    assert.equal(await p('!!document.querySelector("[data-move]")'),false)
    assert.equal(await get(),JSON.stringify(attempt))
  })
})
