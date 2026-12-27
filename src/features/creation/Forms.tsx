import {steps,type Step} from '../../application/creation/temporary'
import {sections} from './sections'
import {Basics} from './Basics'
import {Equipment} from './Equipment'
import {Abilities} from './Abilities'
import {Combat} from './Combat'
import type {Editor} from './Fields'

function Content(editor:Editor){
  switch(editor.step){
    case 'equipment':return <Equipment {...editor}/>
    case 'abilities':return <Abilities {...editor}/>
    case 'combat':return <Combat {...editor}/>
    default:return <Basics {...editor}/>
  }
}
const states={pending:'Pendiente',error:'Con errores',warning:'Con avisos',complete:'Completo'}
export function Review({go,...editor}:Editor & {go?:(s:Step)=>void}){
  return <>
    <p>{editor.report.result.ok?'Ficha válida para revisión.':'Quedan datos pendientes o incorrectos.'} Vista previa sin creación definitiva.</p>
    {steps.slice(0,6).map(step=>{
      const status=editor.report.checks[step]!
      const issues=editor.report.byStep[step]!
      return <section key={step}>
        {go?<button className="cw-row" onClick={()=>go(step)}>{sections[step][0]}<span>Editar →</span></button>:<h2>{sections[step][0]}</h2>}
        <strong data-state={status}>{states[status]}</strong>
        <details><summary>Ver datos · {issues.length} indicaciones</summary>
          <Content {...editor} step={step} update={undefined}/>
          {issues.filter(i=>i.path.endsWith('.id') || i.path.startsWith('stats.')).map((i,n)=><small key={n} data-state={i.severity}>{i.message}</small>)}
        </details>
      </section>
    })}
  </>
}
export function Forms(editor:Editor){
  const {draft,update,step,report}=editor
  const issues=report.byStep[step]??[]
  return <article className="cw-form">
    <small>Entrada manual salvo valores calculados o de catálogo. Los cambios se guardan en esta pestaña si está disponible.</small>
    <Content {...editor}/>
    {issues.length>0 && <div className="cw-notices">
      {report.missing.size>0 && issues.some(i=>report.missing.has(i.path)) && <small>Hay campos pendientes. Puedes volver más tarde.</small>}
      {issues.filter(i=>!report.missing.has(i.path)).map((i,n)=><small key={n} data-state={i.severity}>{i.message}</small>)}
    </div>}
    <details><summary>Modalidad de la ficha</summary>
      <label>El cambio conserva tus datos
        <select value={draft.mode} onChange={e=>update?.({...draft,mode:e.target.value==='new'?'new':'transcription'})}>
          <option value="new">Ficha nueva</option><option value="transcription">Transcribir una ficha</option>
        </select>
      </label>
    </details>
  </article>
}
