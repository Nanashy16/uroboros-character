import assert from 'node:assert/strict'
import { size } from './trash-ui.mjs'

export async function geometry(p) {
  for (const zoom of [100,200]) {
    await p('document.documentElement.style.fontSize="'+zoom+'%"')
    for (const screen of [[320,568],[390,844],[768,1024],[1280,720],[568,320]]) {
      await size(p,screen)
      assert.deepEqual(await p(`(()=>{
        const d=document.querySelector('dialog'), errors=[], boxes=[]
        if(d.scrollWidth>d.clientWidth+1 || document.documentElement.scrollWidth>innerWidth+1) errors.push('ancho')
        for(const n of d.querySelectorAll('input,button,select')) {
          const b=n.getBoundingClientRect()
          if(b.width<44 || b.height<44 || !(n.labels?.length || n.innerText)) errors.push(n.outerHTML.slice(0,100))
          if(boxes.some(a=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top)) errors.push('solape')
          boxes.push(b)
        }
        return errors
      })()`),[],JSON.stringify({zoom,screen}))
    }
  }
  await p('document.documentElement.style.fontSize="100%"')
}
