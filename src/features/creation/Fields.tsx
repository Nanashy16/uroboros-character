import { useId, type ReactNode } from 'react'
import type { CharacterDraft } from '../../application/creation/draft'
import { numericKeys, type inspectDraft } from '../../application/creation/editor'
import type { Step } from '../../application/creation/temporary'

export type Editor = {
  draft:CharacterDraft
  update?:(draft:CharacterDraft)=>void
  report:ReturnType<typeof inspectDraft>
  step:Step
}
export function Card({title,children,expanded=false}:{title:string;children:ReactNode;expanded?:boolean}){
  return <details className="cw-card" open={expanded}><summary>{title}</summary>{children}</details>
}
export function Remove({name,remove}:{name:string;remove:()=>void}){
  return <button className="danger" onClick={()=>{if(confirm('¿Eliminar '+name+' del borrador?'))remove()}}>Eliminar {name}</button>
}
type Scalar=string|number|null|undefined
type Props = {
  editor:Editor; path:string; title:string; value:Scalar
  set:(value:string)=>void; optional?:boolean; multiline?:boolean; options?:string[]
}
export function Field({editor,path,title,value,set,optional,multiline,options}:Props){
  const id=useId()
  const {step,report,update}=editor
  const issue=report.byStep[step]?.find(i=>i.path===path)
  const numeric=numericKeys.has(path.split('.').at(-1)!)
  const pending=!!issue && report.missing.has(path)
  const error=issue?.severity==='error' && !pending
  const message=pending?'Pendiente':issue?.kind==='structure' && numeric?'Introduce un número, por ejemplo 2,5.':issue?.message
  if(!update)return <div className="cw-value"><small>{title}</small>{value==='maximum' && numeric?'Máximo':value||value===0?value:'—'}{message && <small data-state={error?'error':pending?'pending':'warning'}>{message}</small>}</div>
  const props={value:value??'',name:path,'aria-invalid':error,'aria-describedby':message?id:undefined,
    onChange:(e:{target:{value:string}})=>set(e.target.value)}
  return <div><label>{title}{optional?' (opcional)':''}
    {options?<select {...props}><option value="">Selecciona…</option>{options.map(o=><option key={o}>{o}</option>)}</select>:
      multiline?<textarea rows={3} {...props}/>:<input {...props} autoComplete="off" inputMode={numeric?'decimal':'text'}/>}
    </label>{message && <small id={id} data-state={error?'error':pending?'pending':'warning'}>{message}</small>}</div>
}
