import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

export const sizes=[[320,568],[375,667],[390,844],[430,932],[768,1024],[1024,768],[1366,768],[1920,1080]]
export const wait=(p,expr)=>p(`(async()=>{
  for(let i=0;i<240;i++){
    if(${expr})return true
    await new Promise(resolve=>setTimeout(resolve,25))
  }
  throw Error(${JSON.stringify(expr)}+' '+document.body.innerText.slice(0,800))
})()`)
export const visible=(p,selector)=>wait(p,'document.querySelector('+JSON.stringify(selector)+')')
export const click=async(p,selector,twice=false)=>{
  await visible(p,selector)
  await p(`(()=>{const n=document.querySelector(${JSON.stringify(selector)});n.click();if(${twice})n.click()})()`)
}
export const key=async(p,key,code,modifiers=0)=>{
  for(const type of ['keyDown','keyUp'])await p.command('Input.dispatchKeyEvent',{type,key,code:key,
    windowsVirtualKeyCode:code,modifiers,...(key==='Enter'&&type==='keyDown'?{text:'\r'}:{})})
}
export const size=async(p,[width,height])=>{
  await p.command('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
  await p('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))')
}
export async function shot(p,label,dimensions){
  const dir=process.env.URO_CAPTURES
  if(!dir)return
  mkdirSync(dir,{recursive:true})
  await size(p,dimensions)
  const {data}=await p.command('Page.captureScreenshot',{format:'png'})
  writeFileSync(join(dir,label+'-'+dimensions.join('x')+'.png'),Buffer.from(data,'base64'))
}

export async function raw(p,action){
  return p(`new Promise((resolve,reject)=>{
    const req=indexedDB.open('uroboros-character')
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const tx=db.transaction(['characters','settings'],'${action?'readwrite':'readonly'}')
      const c=tx.objectStore('characters'),s=tx.objectStore('settings')
      ${action||''}
      const all=c.getAll(),active=s.get('activeCharacterId'),keys=s.getAllKeys(),mark=s.get('firstInstall')
      tx.oncomplete=()=>{db.close();resolve({rows:all.result,active:active.result??null,keys:keys.result,mark:mark.result})}
      tx.onabort=()=>reject(tx.error)
    }
  })`)
}
export async function seed(p){
  await click(p,'[data-demo]')
  await visible(p,'.selector-trigger')
  const {rows:[a]}=await raw(p)
  assert.equal(a.revision,1)
  return a
}
export function add(p,a,entries){
  const rows=entries.map(([id,name,deletedAt=null])=>({...a,deletedAt,character:{...a.character,id,identity:{...a.character.identity,name}}}))
  return raw(p,'for(const r of '+JSON.stringify(rows)+')c.add(r);')
}

export async function geometry(p){
  const failures=await p(`(()=>{
    const root=document.querySelector('.selector')
    const controls=[...root.querySelectorAll('button,[role=button],label,summary')]
    const boxes=controls.map(n=>n.getBoundingClientRect())
    const errors=[]
    if(document.documentElement.scrollWidth>innerWidth+1)errors.push('document')
    for(const n of [root,...root.querySelectorAll('.cards,.record-info,button,[role=button],article,h2,summary')]){
      if(n.scrollWidth>n.clientWidth+1)errors.push(n.className||n.innerText.slice(0,40))
    }
    for(const [i,b] of boxes.entries()){
      if(b.width<43.99||b.height<43.99||b.left<0||b.right>innerWidth+1) errors.push(controls[i].innerText)
      for(const [j,d] of boxes.slice(i+1).entries()){
        if(controls[i].closest('.cards')!==controls[i+j+1].closest('.cards'))continue
        if(Math.max(b.left-d.right,d.left-b.right,b.top-d.bottom,d.top-b.bottom)<7.99)
          errors.push('separación '+i)
      }
    }
    return errors
  })()`)
  assert.deepEqual(failures,[])
}

// Contraste de las superficies opacas usadas por el selector.
export async function contrast(p,checkFocus=false){
  const {errors,minimum}=await p(`(()=>{
    const luminance=rgb=>rgb.match(/[0-9]+/g).slice(0,3).reduce((sum,v,i)=>{
      const x=v/255
      return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
    },0)
    const ratio=(a,b)=>(Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    function background(n){
      const bg=getComputedStyle(n).backgroundColor
      return bg==='rgba(0, 0, 0, 0)'?background(n.parentElement):luminance(bg)
    }
    const errors=[]
    const minimum={text:21,control:null,focus:null}
    const origin=document.activeElement
    for(const n of document.querySelectorAll('.selector :is(button,[role=button],small,strong,h2,p,label,b,span),.recovery :is(summary,bdi)')){
      const style=getComputedStyle(n)
      const text=ratio(luminance(style.color),background(n))
      minimum.text=Math.min(minimum.text,text)
      if(text<4.5)errors.push(n.tagName+' texto')
      if(n.matches('button,[role=button],summary')){
        const edge=n.matches('summary')?text:Math.max(ratio(luminance(style.borderTopColor),background(n.parentElement)),
          ratio(background(n),background(n.parentElement)))
        minimum.control=Math.min(minimum.control??21,edge)
        if(edge<3)errors.push(n.tagName+' borde')
      }
      if(${checkFocus} && n.matches('button,summary,h2')){
        n.focus({preventScroll:true})
        if(!n.matches(':focus-visible')||style.outlineStyle==='none')errors.push('foco ausente '+n.tagName)
      }
      if(n.matches(':focus-visible') && (n.matches('button,[role=button]') || ${checkFocus})){
        const ring=ratio(luminance(style.outlineColor),background(n.parentElement))
        minimum.focus=Math.min(minimum.focus??21,ring)
        if(ring<3)errors.push('foco')
      }
    }
    if(${checkFocus})origin.focus({preventScroll:true})
    return {errors,minimum}
  })()`)
  assert.deepEqual(errors,[])
  return minimum
}
