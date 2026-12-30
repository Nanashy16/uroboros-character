import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'
import {build,preview,createServer} from 'vite'
import {profile,session} from './helpers/chrome.mjs'
import {sizes,wait,visible,click,key,shot,size,seed,raw,add,geometry,contrast} from './helpers/trash-ui.mjs'
import {startAttempt} from '../src/application/creation/temporary.ts'
import {productionKey} from '../src/application/creation/coordinator.ts'
import {deserialize} from '../src/application/exchange/codec.ts'

const desktop=[1366,768], phone=[390,844], tablet=[768,1024]
const files='[data-files]', copy='[data-copy]', trigger='.selector-trigger'
const text=(p,str)=>wait(p,'document.body.innerText.includes('+JSON.stringify(str)+')')
const focus=(p,q)=>wait(p,'document.activeElement.matches('+JSON.stringify(q)+')')
const escape=p=>key(p,'Escape',27)
const enter=async p=>{
  await click(p,trigger)
  await click(p,files)
  await visible(p,'[data-import]')
}
async function load(p,path){
  await visible(p,'[data-import]')
  await p.command('Page.setInterceptFileChooserDialog',{enabled:true})
  await p('document.querySelector("[data-import]").focus()')
  await key(p,'Enter',13)
  const {result}=await p.command('Runtime.evaluate',{expression:'document.querySelector(".exchange input")'})
  assert.ok(result.objectId,await p('document.body.innerText'))
  await p.command('DOM.setFileInputFiles',{objectId:result.objectId,files:[path]})
}
async function download(p,dir,count){
  await visible(p,'[data-download]')
  await p('document.querySelector("[data-download]").focus()')
  await key(p,'Enter',13)
  await text(p,'Descarga solicitada')
  // Chrome puede reservar un nombre final vacío antes de cerrar el temporal.
  const expected=Buffer.from(await p('preparedBlob.arrayBuffer().then(b=>Array.from(new Uint8Array(b)))'))
  assert.ok(expected.length)
  for(let i=0;i<600;i++){
    const names=readdirSync(dir)
    const paths=names.filter(n=>n.endsWith('.json'))
    if(paths.length===count && !names.some(n=>n.endsWith('.crdownload'))){
      const path=join(dir,paths.find(n=>count===3?n.includes('Coleccion'):count===2?n.endsWith('_1.json'):true))
      const bytes=readFileSync(path)
      if(bytes.length===expected.length){
        assert.deepEqual(bytes,expected)
        return path
      }
    }
    await delay(25)
  }
  assert.fail('Falta descarga '+count)
}
async function app(t,plugins=[]){
  const outDir=profile(t)
  await build({plugins,build:{outDir},logLevel:'error'})
  const server=await preview({build:{outDir},preview:{host:'127.0.0.1',port:0}})
  t.after(()=>server.close())
  return new URL(server.resolvedUrls.local[0]).origin
}

test('D · producción sin red, dos descargas y recuperación selectiva',{timeout:120000},async t=>{
  const url=await app(t), dir=profile(t), folder=profile(t)
  let final
  await session(dir,async(tab,send)=>{
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:folder})
    const p=await tab(url)
    const a=await seed(p)
    const draft=JSON.stringify(startAttempt('new',{kind:'selected',id:a.character.id,revision:1}))
    await p('sessionStorage.setItem('+JSON.stringify(productionKey)+','+JSON.stringify(draft)+')')
    await add(p,a,[['gemela',a.character.identity.name],['baja','Papelera',a.updatedAt]])
    await p('const makeURL=URL.createObjectURL;URL.createObjectURL=blob=>{window.preparedBlob=blob;return makeURL(blob)};true')
    await p.command('Network.enable',{})
    await p.command('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await size(p,desktop)
    await click(p,'.resource-controls button')
    await click(p,'.navigation-button:nth-child(2)')
    await shot(p,'01-ficha',desktop)
    await click(p,'[data-sheet-export]')
    await visible(p,'[data-prepare]')
    await shot(p,'02-individual',tablet)
    await click(p,'[data-prepare]')
    await visible(p,'[data-download]')
    await shot(p,'03-preparado',phone)
    assert.deepEqual(readdirSync(folder),[])
    const path=await download(p,folder,1)
    const bytes=readFileSync(path)
    const before=await raw(p)
    const original=before.rows.find(r=>r.character.id===a.character.id)
    assert.equal(original.revision,2)
    assert.deepEqual(deserialize(bytes).document.records,[original])
    assert.deepEqual(readFileSync(await download(p,folder,2)),bytes)
    await escape(p)
    await focus(p,'[data-sheet-export]')
    await click(p,trigger)
    await visible(p,'[data-open]')
    await shot(p,'04-selector',desktop)
    await key(p,'ArrowRight',39)
    await focus(p,files)
    await key(p,'Enter',13)
    await focus(p,'#file-title')
    await visible(p,'[data-import]')
    await key(p,'Tab',9)
    await focus(p,'[data-import]')
    await shot(p,'05-archivos-teclado',phone)
    await key(p,'Tab',9,8)
    await focus(p,'[data-back]')
    await p('document.querySelector(".exchange input").dispatchEvent(new Event("cancel"))')
    await text(p,'Selección cancelada')
    await shot(p,'06-seleccion-cancelada',phone)
    await load(p,path)
    await visible(p,copy)
    await shot(p,'07-previa-homonimos-confirmacion',desktop)
    await key(p,'Tab',9)
    await focus(p,'[data-file-cancel]')
    await escape(p)
    await focus(p,files)
    assert.deepEqual(await raw(p),before)
    await click(p,files)
    await load(p,path)
    await click(p,copy,true)
    await visible(p,'[data-return]')
    await shot(p,'08-alta',phone)
    const after=await raw(p)
    assert.equal(after.rows.length,before.rows.length+1)
    assert.equal(after.active,before.active)
    const added=after.rows.find(r=>!before.rows.some(b=>b.character.id===r.character.id))
    assert.deepEqual({...added.character,id:a.character.id},original.character)
    await click(p,'[data-return]')
    await click(p,files)
    await click(p,'[data-all]')
    await shot(p,'09-colectiva',tablet)
    await click(p,'[data-prepare]')
    const collection=await download(p,folder,3)
    const records=deserialize(readFileSync(collection)).document.records
    assert.deepEqual(records.map(r=>r.character.id).sort(),after.rows.filter(r=>!r.deletedAt).map(r=>r.character.id).sort())
    await escape(p)
    await click(p,files)
    await load(p,collection)
    await visible(p,'[data-choice]')
    await shot(p,'10-elegir-coleccion',tablet)
    await click(p,'[data-choice]:nth-child(2)')
    await click(p,copy)
    await click(p,'[data-open-copy]')
    await visible(p,trigger)
    const opened=await raw(p)
    assert.equal(opened.rows.length,after.rows.length+1)
    assert.ok(!after.rows.some(r=>r.character.id===opened.active))
    assert.deepEqual({...opened.rows.find(r=>r.character.id===opened.active).character,id:records[1].character.id},records[1].character)
    await click(p,'.resource-controls button')
    await wait(p,'document.querySelector(".save-status").textContent==="Guardado"')
    final=await raw(p)
    assert.equal(final.rows.find(r=>r.character.id===opened.active).revision,2)
    assert.deepEqual(final.rows.filter(r=>r.character.id!==opened.active),after.rows)
    assert.equal(await p('sessionStorage.getItem('+JSON.stringify(productionKey)+')'),draft)
  })
  await session(dir,async tab=>{
    const p=await tab(url)
    await visible(p,trigger)
    assert.deepEqual(await raw(p),final)
  })
})

test('D · geometría, archivos hostiles, retirada, papelera y conflicto de coincidencias',{timeout:120000},async t=>{
  const url=await app(t), path=join(profile(t),'prueba.json')
  await session(profile(t),async tab=>{
    const p=await tab(url), a=await seed(p)
    const id='origen-'+ 'x'.repeat(90)
    await raw(p,'s.put(true,["retiredCharacterId",'+JSON.stringify(id)+'])')
    await add(p,a,[['baja','Baja',a.updatedAt]])
    const doc={format:'uroboros',kind:'character',formatVersion:1,app:'uroboros-character',exportedAt:a.createdAt,records:[a]}
    await enter(p)
    for(const [data,label,name] of [['{','JSON dañado','11-corrupto'],[JSON.stringify({...doc,formatVersion:2}),'Versión incompatible','12-incompatible'],['','Archivo vacío','13-vacio']]){
      writeFileSync(path,data)
      await load(p,path)
      await text(p,label)
      await shot(p,name,phone)
    }
    const name='<img src=x onerror=alert(1)>'+ 'L'.repeat(110)
    a.character.identity.name=name
    for(const [target,label,photo] of [['baja','permanecerá','14-papelera'],[id,'Identificador retirado','15-retirado']]){
      a.character.id=target
      writeFileSync(path,JSON.stringify(doc))
      await load(p,path)
      await text(p,label)
      assert.equal(await p('!!document.querySelector(".exchange img")'),false)
      await shot(p,photo,desktop)
      if(target==='baja'){
        await escape(p)
        await click(p,files)
      }
    }
    await key(p,'Tab',9)
    for(const zoom of [100,200]){
      await p('document.documentElement.style.fontSize="'+zoom+'%"')
      for(const dims of sizes)for(const d of [dims,[...dims].reverse()]){
        await size(p,d)
        await geometry(p)
        await contrast(p)
      }
    }
    // Reproducir métricas anchas del fondo inerte incluso con las fuentes de macOS.
    await size(p,[320,568])
    await p('document.querySelector(".app-title").style.letterSpacing="2rem"')
    await geometry(p)
    await p('document.querySelector(".app-title").style.letterSpacing=""')
    await shot(p,'16-texto-200',tablet)
    await p('document.documentElement.style.fontSize="100%"')
    const before=await add(p,a,[['externo',name]])
    await click(p,copy)
    await text(p,'Han cambiado las coincidencias')
    assert.deepEqual(await raw(p),before)
    await load(p,path)
    await visible(p,copy)
    await p("window.addOriginal=IDBObjectStore.prototype.add;IDBObjectStore.prototype.add=function(){throw new DOMException('test','QuotaExceededError')};true")
    await click(p,copy)
    await text(p,'No hay espacio')
    await shot(p,'17-espacio',phone)
    assert.deepEqual(await raw(p),before)
  })
})

test('D · StrictMode, selector vacío, alta sin selección y refresco posterior',async t=>{
  const server=await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error'})
  await server.listen()
  t.after(()=>server.close())
  const url=new URL(server.resolvedUrls.local[0]).origin
  await session(profile(t),async tab=>{
    const p=await tab(url)
    const a=await seed(p)
    await raw(p,'c.clear();s.delete("activeCharacterId")')
    const q=await tab(url)
    await click(q,files)
    await visible(q,'[data-import]')
    assert.equal(await q('!!document.querySelector("[data-single],[data-all]")'),false)
    await shot(q,'18-sin-personajes',phone)
    const path=join(profile(t),'individual.json')
    writeFileSync(path,JSON.stringify({format:'uroboros',kind:'character',formatVersion:1,app:'uroboros-character',exportedAt:a.createdAt,records:[a]}))
    await load(q,path)
    await visible(q,copy)
    assert.equal((await raw(q)).rows.length,0)
    await q(`window.cursor=IDBObjectStore.prototype.openCursor
      IDBObjectStore.prototype.openCursor=function(...args){
        if(this.name==='characters'&&this.transaction.mode==='readonly')throw Error('test')
        return cursor.apply(this,args)
      };true`)
    await click(q,copy)
    await visible(q,'[data-refresh]')
    await shot(q,'19-alta-sin-lista',phone)
    // INC-T07D-01 permite salir. Este recorrido conserva el reintento sin salir.
    await visible(q,'[data-return]')
    await text(q,'Copia creada. Lista sin actualizar.')
    const saved=await raw(q)
    await q('IDBObjectStore.prototype.openCursor=cursor;true')
    await click(q,'[data-refresh]')
    await visible(q,'[data-open-copy]')
    const data=await raw(q)
    assert.deepEqual(data,saved)
    assert.equal(data.rows.length,1)
    assert.equal(data.active,null)
    await click(q,'[data-return]')
    await click(q,files)
    await click(q,'[data-single]')
    await click(q,'.file-list button')
    await click(q,'[data-prepare]')
    await visible(q,'[data-download]')
    await q('window.dispatchEvent(new Event("pageshow"))')
    await text(q,'Vuelve a preparar')
    assert.equal(await q('!!document.querySelector("[data-download]")'),false)
  })
})

test('D · respuesta perdida tras alta, consulta sin reenvío',async t=>{
  // Solo en este build de ensayo, perder la respuesta del puerto después de complete.
  const url=await app(t,[{name:'respuesta-perdida',enforce:'pre',transform(code,id){
    if(id.endsWith('/app/useExchange.ts'))return code.replace('session.importer(localImport(), guard)',
      'session.importer({...localImport(),async insert(...args){await localImport().insert(...args);await new Promise(r=>window.releaseInsert=r);throw Error("lost")}},guard)')
  }}])
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await seed(p)
    await enter(p)
    await load(p,join(process.cwd(),'tests/fixtures/exchange/full.json'))
    await click(p,copy,true)
    await wait(p,'!!window.releaseInsert')
    await escape(p)
    await text(p,'Si cierras la página')
    assert.equal(await p('!!document.querySelector("[data-return]")'),false)
    await p('window.dispatchEvent(new Event("pagehide"));window.dispatchEvent(new Event("pageshow"));releaseInsert()')
    await visible(p,'[data-check]')
    await shot(p,'20-incierta-simulada',phone)
    const before=await raw(p)
    assert.equal(before.rows.length,2)
    await escape(p)
    assert.equal(await p('!!document.querySelector("[data-return]")'),false)
    await click(p,'[data-check]')
    await visible(p,'dialog[open]')
    await text(p,'idéntica')
    await shot(p,'21-consulta-simulada',tablet)
    assert.deepEqual(await raw(p),before)
  })
})

test('D · API ausente, cancelación de lectura, colección larga y liberación al reanudar',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    const a=await seed(p)
    const path=join(profile(t),'coleccion.json')
    const records=Array.from({length:80},(_,i)=>({...a,character:{...a.character,id:'id-'+i+'x'.repeat(80)}}))
    writeFileSync(path,JSON.stringify({format:'uroboros',kind:'collection',formatVersion:1,app:'uroboros-character',exportedAt:a.createdAt,records}))
    await enter(p)
    await p('window.readFile=File.prototype.arrayBuffer;File.prototype.arrayBuffer=undefined')
    await click(p,'[data-import]')
    await text(p,'No puedes elegir archivos')
    await p('File.prototype.arrayBuffer=function(){return new Promise(resolve=>window.finishRead=()=>resolve(readFile.call(this)))};true')
    await load(p,path)
    await text(p,'Comprobando archivo')
    await shot(p,'22-lectura',phone)
    await escape(p)
    await focus(p,files)
    await p('File.prototype.arrayBuffer=readFile;finishRead()')
    await click(p,files)
    await load(p,path)
    await visible(p,'[data-choice]')
    assert.equal(await p('document.querySelectorAll("[data-choice]").length'),80)
    await shot(p,'23-coleccion-larga',tablet)
    await p('document.documentElement.style.fontSize="200%"')
    await size(p,[320,568])
    await geometry(p)
    await p('document.documentElement.style.fontSize="100%"')
    await click(p,'[data-choice]:last-child')
    await visible(p,copy)
    await p('window.dispatchEvent(new Event("pageshow"))')
    await visible(p,'[data-single]')
    assert.equal(await p('!!document.querySelector("[data-copy]")'),false)
    await p('window.freed=0;const revoke=URL.revokeObjectURL;URL.revokeObjectURL=u=>{freed++;revoke(u)};true')
    await click(p,'[data-single]')
    await click(p,'[data-prepare]')
    await visible(p,'[data-download]')
    await p('window.dispatchEvent(new Event("pageshow"))')
    await wait(p,'freed===1')
    await click(p,'[data-single]')
    await click(p,'[data-prepare]')
    await visible(p,'[data-download]')
    await escape(p)
    await wait(p,'freed===2')
    assert.deepEqual((await raw(p)).rows,[a])
  })
})

test('D · otra ficha, guardia de borrador, selección externa y revisión obsoleta',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const p=await tab(url), a=await seed(p)
    const before=await add(p,a,[['otra','Otra']])
    await enter(p)
    const attempt={...startAttempt('new',{kind:'selected',id:a.character.id,revision:1}),uncertain:true}
    await p('sessionStorage.setItem('+JSON.stringify(productionKey)+','+JSON.stringify(JSON.stringify(attempt))+')')
    await click(p,'[data-all]')
    await click(p,'[data-prepare]')
    await text(p,'sesión está ocupada')
    assert.deepEqual(await raw(p),before)
    await p('sessionStorage.removeItem('+JSON.stringify(productionKey)+')')
    await click(p,'[data-single]')
    await click(p,'.file-list button:last-child')
    await raw(p,'const r=c.get("otra");r.onsuccess=()=>c.put({...r.result,revision:2})')
    await click(p,'[data-prepare]')
    await text(p,'La ficha ha cambiado')
    await click(p,'[data-back]')
    await click(p,files)
    await click(p,'[data-single]')
    await click(p,'.file-list button:last-child')
    await click(p,'[data-prepare]')
    await visible(p,'[data-download]')
    await text(p,'Rev. 2')
    assert.equal((await raw(p)).active,a.character.id)
    await escape(p)
    await click(p,files)
    await load(p,join(process.cwd(),'tests/fixtures/exchange/full.json'))
    await visible(p,copy)
    const external=await raw(p,'s.put("otra","activeCharacterId")')
    await click(p,copy)
    await text(p,'La selección ha cambiado')
    assert.deepEqual(await raw(p),external)
  })
})

test('D · recuperación en instalación nueva con consentimiento separado',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await visible(p,'[data-empty]')
    assert.equal((await raw(p)).mark,'pending')
    await shot(p,'24-bienvenida',phone)
    await click(p,'[data-empty]',true)
    await visible(p,files)
    const empty=await raw(p)
    assert.equal(empty.mark,'done')
    assert.deepEqual(empty.rows,[])
    await click(p,files)
    await load(p,join(process.cwd(),'tests/fixtures/exchange/full.json'))
    await visible(p,copy)
    assert.deepEqual(await raw(p),empty)
    await click(p,copy)
    await click(p,'[data-return]')
    const data=await raw(p)
    assert.equal(data.active,null)
    assert.equal(data.rows.length,1)
    assert.deepEqual(data.keys,empty.keys)
    await focus(p,'[data-open][data-restored=true]')
  })
})

test('D · doble toque, confirmación única y vuelta al borrador',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    const a=await seed(p)
    const draft=startAttempt('new',{kind:'selected',id:a.character.id,revision:1})
    draft.draft.identity.name='Borrador del norte'
    const value=JSON.stringify(draft)
    await p('sessionStorage.setItem('+JSON.stringify(productionKey)+','+JSON.stringify(value)+')')
    await size(p,phone)
    await p.command('Emulation.setTouchEmulationEnabled',{enabled:true})
    await click(p,trigger)
    await visible(p,'[data-open]')
    const points=await p(`(()=>{
      const {x,y,width,height}=document.querySelector('[data-files]').getBoundingClientRect()
      return [{x:x+width/2,y:y+height/2}]
    })()`)
    for(let i=0;i<2;i++){
      await p.command('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points})
      await p.command('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    await visible(p,'[data-import]')
    assert.deepEqual((await raw(p)).rows,[a])
    await load(p,join(process.cwd(),'tests/fixtures/exchange/full.json'))
    await visible(p,copy)
    await focus(p,'#file-title')
    await click(p,copy,true)
    await click(p,'[data-return]')
    await click(p,'.create-entry')
    await text(p,'Borrador del norte')
    await visible(p,'.cw-center .primary:enabled')
    assert.equal(await p('sessionStorage.getItem('+JSON.stringify(productionKey)+')'),value)
    const end=await raw(p)
    assert.equal(end.rows.length,2)
    assert.equal(end.active,a.character.id)
  })
})

for(const exit of ['Escape','botón','Escape sin selección']){
  test('INC-T07D-01 · fallo persistente y salida por '+exit,async t=>{
    const url=await app(t)
    await session(profile(t),async tab=>{
      const p=await tab(url)
      const original=exit==='Escape sin selección' ? null : await seed(p)
      if(original)await enter(p)
      else {
        await click(p,'[data-empty]')
        await click(p,files)
      }
      await load(p,join(process.cwd(),'tests/fixtures/exchange/full.json'))
      await visible(p,copy)
      await p(`window.failures=0;window.writes=0
        const transaction=IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction=function(...args){
          if(args[1]==='readwrite') writes++
          return transaction.apply(this,args)
        }
        window.cursor=IDBObjectStore.prototype.openCursor
        IDBObjectStore.prototype.openCursor=function(...args){
          if(this.name==='characters'&&this.transaction.mode==='readonly'){
            failures++
            throw Error('list unavailable')
          }
          return cursor.apply(this,args)
        };true`)
      await click(p,copy)
      const failure='Copia creada. Lista sin actualizar.'
      await text(p,failure)
      const saved=await raw(p)
      assert.equal(saved.rows.length,original?2:1)
      assert.equal(saved.active,original?.character.id??null)
      if(original)assert.deepEqual(saved.rows.find(r=>r.character.id===saved.active),original)
      assert.equal(await p('writes'),1)
      for(let i=2;i<=3;i++){
        await click(p,'[data-refresh]')
        await wait(p,'failures==='+i)
        await text(p,failure)
        assert.equal(await p('!!document.querySelector("[data-copy],[data-open-copy]")'),false)
      }
      if(exit.startsWith('Escape'))await escape(p)
      else {
        assert.equal(await p('document.querySelector("[data-return]")?.textContent'),'Volver a Personajes')
        await click(p,'[data-return]')
      }
      assert.equal(await p('!!document.querySelector(".exchange")'),false,'Archivos sigue bloqueado')
      await visible(p,'.selector [role=alert]')
      await focus(p,'#selector-title')
      await text(p,failure)
      assert.ok(await p('failures>=4'))
      if(exit==='Escape')await shot(p,'25-error-persistente',phone)
      await key(p,'Tab',9)
      await focus(p,'header button')
      await p('IDBObjectStore.prototype.openCursor=cursor;true')
      await click(p,'.selector > button')
      await focus(p,'[data-open][data-restored=true]')
      assert.equal(await p('document.querySelectorAll("[data-open]").length'),saved.rows.length)
      assert.deepEqual(await raw(p),saved)
      assert.equal(await p('writes'),1)
      if(original){
        await escape(p)
        await focus(p,trigger)
      }
    })
  })
}

test('OBS-T07D-01 · bienvenida obsoleta no cambia fichas ni configuración',async t=>{
  const url=await app(t)
  await session(profile(t),async tab=>{
    const tabs=[]
    for(let i=0;i<4;i++){
      const p=await tab(url)
      await visible(p,'[data-empty]')
      await visible(p,'[data-demo]')
      tabs.push(p)
    }
    const a=await seed(tabs[0])
    // Cada pestaña conserva una bienvenida anterior a la mutación externa.
    const cases=[
      's.delete("activeCharacterId");s.put("pending","firstInstall")',
      'c.clear();s.put("incompatible","firstInstall")',
      's.put("pending","firstInstall");s.put(true,["retiredCharacterId","reservado"])',
    ]
    for(const [index,mutation] of cases.entries()){
      const p=tabs[index+1]
      const before=await raw(p,mutation)
      if(!index)assert.deepEqual(before.rows,[a])
      await p(`window.changes=0
        for(const method of ['put','add','delete','clear']){
          const original=IDBObjectStore.prototype[method]
          IDBObjectStore.prototype[method]=function(...args){
            changes++
            return original.apply(this,args)
          }
        };true`)
      await click(p,'[data-empty]')
      await text(p,'La instalación cambió')
      assert.equal(await p('changes'),0)
      assert.deepEqual(await raw(p),before)
    }
  })
})
