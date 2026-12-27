import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { executable, profile, session } from './helpers/chrome.mjs'
import { character } from './helpers/creation-input.mjs'
import { previewKey } from '../src/application/creation/temporary.ts'

async function wait(page,expression){
  for(let i=0;i<200;i++){
    try { if(await page('Boolean('+expression+')'))return }catch{ /* recarga */ }
    await new Promise(resolve=>setTimeout(resolve,50))
  }
  throw Error(expression+' — '+await page('document.body.innerText || document.body.innerHTML'))
}
const key=JSON.stringify(previewKey)
const raw='sessionStorage.getItem('+key+')'
const value='JSON.parse('+raw+')'
const modal='document.querySelector("dialog").open'
const focus='document.activeElement'
const press=async(page,key,code)=>{
  for(const type of ['keyDown','keyUp'])await page.command('Input.dispatchKeyEvent',
    {type,key,code:key,windowsVirtualKeyCode:code,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})})
}
async function tap(page,selector){
  await page('document.querySelector('+JSON.stringify(selector)+').click()')
}
async function layout(page,width,height){
  await page.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  const result=await page(`(async()=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    const boxes=[...document.querySelectorAll('button,select,input,textarea,summary')].filter(e=>e.checkVisibility())
      .map(e=>({label:e.outerHTML.slice(0,65),...e.getBoundingClientRect().toJSON()}))
    return {
      fits:document.documentElement.scrollWidth<=innerWidth,
      touch:boxes.every(b=>b.height>=44&&b.width>=44),
      overlaps:boxes.flatMap((a,i)=>boxes.slice(i+1).filter(b=>a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top).map(b=>[a.label,b.label])),
      compact:!!document.querySelector('nav select')?.offsetWidth,
      actions:[...document.querySelectorAll('footer button')].every(b=>b.offsetTop+b.offsetHeight<=document.documentElement.scrollHeight),
    }
  })()`)
  assert.deepEqual(result,{fits:true,touch:true,overlaps:[],compact:width<=1024,actions:true},width+'×'+height)
}

async function wizardServer(t){
  const server=await createServer({cacheDir:'node_modules/.vite-c1',logLevel:'error',server:{port:0,host:'127.0.0.1'},
    plugins:[{name:'entrada-de-prueba',configureServer(server){
      server.middlewares.use((req,res,next)=>{if(req.url==='/')req.url='/creacion.html';next()})
    }}]})
  await server.listen()
  t.after(()=>server.close())
  return new URL(server.resolvedUrls.local[0]).origin
}

test('Asistente aislado · Chrome real, teclado, recuperación y geometría',{timeout:120000},async t=>{
  const bin=executable()
  const url=await wizardServer(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    const ready='document.querySelector(".cw-choices button")'
    await wait(p,ready)
    assert.equal(await p(raw),null)
    assert.deepEqual(await p('indexedDB.databases()'),[])
    await p('sessionStorage.setItem("other","keep")')
    const enter=()=>press(p,'Enter',13)
    const next=()=>press(p,'Tab',9)
    await next()
    await next()
    assert.equal(await p(focus+'==='+ready),true)
    await enter()
    await wait(p,'document.querySelector("input")')
    const id=await p(value+'.id')
    assert.equal(await p(value+'.draft.mode'),'new')
    assert.equal(await p('document.activeElement.tagName'),'H1')
    assert.equal(await p('document.querySelector("progress").getAttribute("aria-label")'),'Posición en el asistente')
    assert.equal(await p('document.querySelector("input").labels[0].innerText.trim()'),'Nombre')
    assert.equal(await p('document.querySelector("[role=status]").innerText.includes("pestaña")'),true)
    await next()
    await p.command('Input.insertText',{text:'Luz'})
    await wait(p,value+'.draft.identity.name==="Luz"')
    for(const [w,h] of [[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080],[390,350]])
      await layout(p,w,h)
    await layout(p,1366,768)
    await tap(p,'.later')
    assert.deepEqual(await p(value+'.pending'),['identity'])
    assert.equal(await p(value+'.step'),'attributes')
    assert.equal(await p(value+'.draft.identity.name'),'Luz')
    await tap(p,'footer button')
    assert.equal(await p('document.querySelector("input").value'),'Luz')
    await tap(p,'nav li:nth-child(2) button')
    for(let i=2;i<=6;i++){
      assert.equal(await p('document.querySelector("progress").value'),i)
      for(let j=0;j<40&&!await p(focus+'.matches("footer .primary")');j++)await next()
      assert.equal(await p(focus+'.matches("footer .primary")'),true)
      await enter()
    }
    assert.equal(await p(value+'.visited.length'),7)
    assert.equal(await p(value+'.step'),'review')
    assert.equal(await p(value+'.id'),id)
    assert.equal(await p('document.querySelectorAll(".cw-row").length'),6)
    await tap(p,'.cw-row')
    await tap(p,'footer button:last-child')
    assert.equal(await p(value+'.step'),'review')
    await tap(p,'.cw-row')
    await p('document.querySelector("input").focus()')
    await p.command('Input.insertText',{text:'Sol'})
    const previous=await p(value)
    assert.ok(previous.draft.identity.name.includes('Sol'))
    const reload=async()=>{
      await p('window.previousDocument=true')
      await p.command('Page.reload')
      await wait(p,'!window.previousDocument && document.querySelector("h1")?.textContent==="Tienes una ficha sin terminar"')
    }
    await reload()
    assert.deepEqual(await p(value),previous)
    assert.ok(await p('document.body.innerText.includes("Sol")'))
    await tap(p,'article .primary')
    assert.equal(await p('document.querySelector("input").value'),previous.draft.identity.name)
    await p('document.querySelector("header button").focus()')
    await enter()
    await wait(p,modal)
    assert.equal(await p(focus+'.matches("dialog .primary")'),true)
    await press(p,'Escape',27)
    await wait(p,'!'+modal)
    assert.equal(await p(focus+'.matches("header button")'),true)
    await press(p,'Escape',27)
    await wait(p,modal)
    await tap(p,'dialog .primary')
    assert.equal(await p(modal),false)
    await tap(p,'header button')
    await tap(p,'dialog button:nth-of-type(2)')
    await wait(p,'document.body.innerText.includes("Vista previa cerrada")')
    assert.deepEqual(await p(value),previous)
    const q=await tab(url)
    await wait(q,ready)
    assert.equal(await q(raw),null)
    await q('sessionStorage.setItem('+key+','+JSON.stringify(JSON.stringify(previous))+')')
    await q.command('Page.reload')
    await wait(q,'document.body.innerText.includes("Tienes una ficha")')
    await tap(q,'article .danger')
    await tap(q,'dialog .danger')
    assert.equal(await q(raw),null)
    assert.deepEqual(await p(value),previous)
    await tap(p,'.cw-center button')
    await tap(p,'article .primary')
    await tap(p,'header button')
    await tap(p,'dialog .danger')
    assert.equal(await p(raw),null)
    assert.equal(await p('sessionStorage.other'),'keep')
    await tap(p,'.cw-center button')
    await tap(p,'.cw-choices button:last-child')
    assert.equal(await p(value+'.draft.mode'),'transcription')
    await tap(p,'header button')
    assert.equal(await p(raw),null)
    assert.deepEqual(await p('indexedDB.databases()'),[])
    for(const issue of ['uncertain','origin']){
      const copy=structuredClone(previous)
      if(issue==='uncertain')copy.uncertain=true
      else copy.origin={kind:'selected',id:'A',revision:1}
      await p('sessionStorage.setItem('+key+','+JSON.stringify(JSON.stringify(copy))+')')
      await reload()
      assert.equal(await p('document.querySelector("article .primary")'),null)
      assert.ok(await p('document.querySelector("[role=alert]").textContent'))
      assert.deepEqual(await p(value),copy)
    }
    await p('sessionStorage.removeItem('+key+');void Object.defineProperty(window,"sessionStorage",{get(){throw Error()}})')
    await tap(p,'header button')
    await tap(p,'.cw-center button')
    await tap(p,'.cw-choices button')
    await p('document.querySelector("input").focus()')
    await p.command('Input.insertText',{text:'Memoria'})
    await tap(p,'header button')
    await tap(p,'dialog button:nth-of-type(2)')
    assert.equal(await p(modal),true)
    assert.ok(await p('document.querySelector("dialog [role=alert]").textContent'))
    await tap(p,'dialog .primary')
    assert.equal(await p('document.querySelector("input").value'),'Memoria')
    await tap(p,'header button')
    await tap(p,'dialog .danger')
    assert.deepEqual(await p('indexedDB.databases()'),[])

    // Solo el banco de pruebas prepara una ficha en el perfil desechable.
    const read='Promise.all([repo.getActiveCharacterId(),repo.list(),repo.list("trash")])'
    await q(`(async()=>{
      const api=await import('/src/infrastructure/local/character-repository.ts')
      window.repo=api.createIndexedDbCharacterRepository()
      await repo.save(${JSON.stringify(character('original'))},null)
      await repo.setActiveCharacterId('original')
    })()`)
    const before=await q(read)
    assert.equal(before[0],'original')
    const check=await tab(url)
    await wait(check,ready)
    await tap(check,'.cw-choices button')
    await check('document.querySelector("input").focus()')
    await check.command('Input.insertText',{text:'Otra ficha'})
    await tap(check,'footer .primary')
    await tap(check,'header button')
    await tap(check,'dialog .danger')
    assert.deepEqual(await q(read),before)
  },bin)
})

test('INC-C1-01/02 · Chrome P-C1-81 a 100, consulta y descarte sin alterar personajes',{timeout:120000},async t=>{
  const bin=executable(), url=await wizardServer(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".cw-choices button")')
    const db=`import('/src/infrastructure/local/character-repository.ts').then(async api=>{
      const repo=api.createIndexedDbCharacterRepository()
      return [await repo.getActiveCharacterId(),await repo.list(),await repo.list('trash')]
    })`
    await p(`import('/src/infrastructure/local/character-repository.ts').then(async api=>{
      const repo=api.createIndexedDbCharacterRepository()
      await repo.save(${JSON.stringify(character('A'))},null)
      await repo.setActiveCharacterId('A')
    })`)
    const original=await p(db)
    assert.equal(original[0],'A')
    await tap(p,'.cw-choices button')
    await p('document.querySelector("input").focus()')
    await p.command('Input.insertText',{text:'Elara'})
    await tap(p,'.cw-card summary')
    await p('document.querySelector("textarea").focus()')
    await p.command('Input.insertText',{text:'Mi nota'})
    await tap(p,'footer .later')
    await p('document.querySelector("input").focus()')
    await p.command('Input.insertText',{text:'-2'})
    const initial=await p(raw)
    const snapshot=JSON.parse(initial)
    assert.equal(snapshot.step,'attributes')
    assert.deepEqual(snapshot.pending,['identity'])
    await p.command('Page.enable')
    await p.command('Page.addScriptToEvaluateOnNewDocument',{source:`{
      window.counts=[0,0]
      const proto=Storage.prototype
      const {setItem,removeItem,getItem}=proto
      let fail=false
      proto.setItem=function(k,v){
        if(k===${key})counts[0]++
        return setItem.call(this,k,v)
      }
      proto.removeItem=function(k){
        removeItem.call(this,k)
        if(k===${key}){counts[1]++;fail=true}
      }
      proto.getItem=function(k){
        if(fail&&k===${key}){fail=false;throw Error('verificación')}
        return getItem.call(this,k)
      }
    }`})
    async function reload(){
      await p('window.previousDocument=true')
      await p.command('Page.reload')
      await wait(p,'!window.previousDocument && document.querySelector("article [aria-expanded]")')
    }
    const review='article [aria-expanded]'
    const unchanged=async expected=>{
      assert.equal(await p(raw),expected)
      assert.deepEqual(await p('counts'),[0,0])
    }
    await reload()
    await tap(p,review)
    await unchanged(initial)
    assert.equal(await p('document.querySelectorAll("input,textarea,select").length'),0)
    assert.match(await p('document.body.innerText'),/Solo lectura/)
    assert.match(await p('document.body.innerText'),/Mi nota/)
    await tap(p,review)
    await unchanged(initial)
    assert.equal(await p('document.querySelector("article [aria-expanded]").ariaExpanded'),'false')
    await tap(p,review)
    await reload()
    await unchanged(initial)
    for(const delta of [{uncertain:true},{origin:{kind:'selected',id:'A',revision:1}}]){
      const other=JSON.stringify({...snapshot,...delta})
      await p('sessionStorage.setItem('+key+','+JSON.stringify(other)+')')
      await reload()
      await tap(p,review)
      assert.equal(await p('!!document.querySelector("article .primary")'),false)
      assert.match(await p('document.body.innerText'),/Solo lectura/)
      await tap(p,review)
      await unchanged(other)
    }
    await p('sessionStorage.setItem('+key+','+JSON.stringify(initial)+')')
    await reload()
    await tap(p,review)
    await tap(p,'article .primary')
    await unchanged(initial)
    assert.equal(await p('document.querySelector("input").value'),'-2')
    assert.equal(await p('document.querySelector("progress").value'),2)
    assert.deepEqual(await p(db),original)
    async function remove(){
      await tap(p,'header button')
      await tap(p,'dialog .danger')
      assert.equal(await p(modal),true)
      assert.match(await p('document.querySelector("dialog [role=alert]").textContent'),/verificar el descarte/)
      assert.equal(await p(raw),null)
      assert.equal(await p('document.querySelector("[role=status]").dataset.saved'),'false')
    }
    await remove()
    await tap(p,'dialog .primary')
    await p('document.querySelector("input").focus()')
    await p.command('Input.insertText',{text:'3'})
    const latest=await p('document.querySelector("input").value')
    assert.match(latest,/3/)
    assert.deepEqual(await p('counts'),[0,1])
    await tap(p,'[data-restore]')
    assert.equal(await p(value+'.draft.attributes.strength.value'),latest)
    assert.equal(await p(value+'.id'),snapshot.id)
    assert.equal(await p('document.querySelector("[role=status]").dataset.saved'),'true')
    assert.deepEqual(await p('counts'),[1,1])
    await remove()
    await tap(p,'dialog .danger')
    assert.equal(await p(modal),false)
    assert.deepEqual(await p('counts'),[1,2])
    assert.equal(await p(raw),null)
    assert.deepEqual(await p(db),original)
  },bin)
})

test('C2 · recorrido completo, aplazamiento, catálogo y edición desde revisión',{timeout:120000},async t=>{
  const bin=executable(), url=await wizardServer(t)
  await session(profile(t),async tab=>{
    const p=await tab(url)
    await wait(p,'document.querySelector(".cw-choices button")')
    await tap(p,'.cw-choices button:last-child')
    const fill=async(name,text)=>{
      const selector=JSON.stringify('[name="'+name+'"]')
      await p('document.querySelector('+selector+').focus()')
      await p.command('Input.insertText',{text})
      assert.equal(await p('document.querySelector('+selector+').value'),text)
    }
    const next=()=>tap(p,'footer .primary')
    await fill('identity.name','Ada')
    await tap(p,'footer .later')
    await tap(p,'footer button')
    for(const k of ['race','ethics','mentality','style'])await fill('identity.'+k,k)
    assert.deepEqual(await p(value+'.pending'),[])
    await next()
    for(const [i,k] of ['strength','dexterity','vitality','intelligence','wisdom','energy'].entries()){
      if(i)await tap(p,'.cw-form > details:nth-of-type('+(i+1)+') summary')
      await fill('attributes.'+k+'.value','3')
    }
    await layout(p,390,844)
    await next()
    await fill('money','4,50')
    await p('window.confirm=()=>false;void 0')
    await tap(p,'.cw-form button')
    assert.equal(await p(value+'.draft.progression.totalXp'),null)
    await p('window.confirm=()=>true;void 0')
    await tap(p,'.cw-form button')
    assert.equal(await p(value+'.draft.money'),'4,50')
    await next()
    await tap(p,'.cw-form > button:last-of-type')
    await fill('inventory[0].name','Anillo')
    await p('(()=>{const s=document.querySelector(".cw-card select");s.selectedIndex=3;s.dispatchEvent(new Event("change",{bubbles:true}))})()')
    await fill('inventory[0].quantity','1')
    await fill('inventory[0].equippedQuantity','0')
    await layout(p,320,568)
    await next()
    const group='.cw-form section:nth-of-type(3)'
    await tap(p,group+' summary')
    await tap(p,group+' details details summary')
    await tap(p,group+' details details button')
    assert.equal(await p(value+'.draft.miracles.length'),1)
    await tap(p,group+' > button')
    await fill('miracles[1].name','Aura')
    await layout(p,768,1024)
    await next()
    await fill('resources.health.current','0')
    await tap(p,'.cw-form .cw-pair > div:nth-child(2) button')
    assert.equal(await p(value+'.draft.resources.mana.current'),'maximum')
    for(const k of ['physicalProtection',...['fire','water','light','arcane','earth','wind','darkness'].map(x=>'magicalProtection.'+x)])await fill('combat.'+k,'0')
    await next()
    await wait(p,'document.body.innerText.includes("Ficha válida para revisión")')
    await layout(p,1366,768)
    await tap(p,'.cw-row')
    assert.equal(await p('document.querySelector("input").value'),'Ada')
    await tap(p,'footer button:last-child')
    assert.equal(await p(value+'.step'),'review')
    assert.deepEqual(await p('indexedDB.databases()'),[])
  },bin)
})
