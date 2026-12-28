import {CreationRecovery} from './CreationRecovery'
import {CreationConfirmation} from './CreationConfirmation'
import {compatible, type Coordinator} from '../../application/creation/coordinator'
import {Forms,Review} from './Forms'
import {inspectDraft} from '../../application/creation/editor'
import { sections } from './sections'
import { useEffect, useRef, useState } from 'react'
import { createEmptyDraft, type CharacterDraft } from '../../application/creation/draft'
import { navigate, startAttempt, steps, type Attempt, type openDraft, type Step } from '../../application/creation/temporary'
import { Navigation } from './Navigation'

type Mode = CharacterDraft['mode']
const modes = {new:'Ficha nueva', transcription:'Transcribir una ficha'}
const memory = 'La última edición solo está en memoria. Si sales o recargas, puedes perderla.'
const warning = {
  corrupt:'No se puede leer el borrador de esta pestaña.',
  invalid:'El borrador contiene datos incompatibles.',
  version:'Esta versión del borrador no es compatible.',
  unavailable:'No se puede acceder al borrador temporal. Puedes continuar en memoria.',
}

function ModeSelection({choose,live}:{live:boolean;choose:(mode:Mode)=>void}) {
  return <section className="cw-center">
    <svg className="cw-land" viewBox="0 0 360 92" aria-hidden="true">
      <g fill="none" stroke="currentColor">
        <circle cx="180" cy="50" r="32" strokeDasharray="2 4"/>
        <path d="M155 51a25 25 0 1 1 50 0M180 1v12M128 50h14m76 0h14M144 14l9 9m54 0 9-9"/>
        <path fill="#121212" d="M8 81h52l54-30 18 9 48-25 43 29 25-16 53 33h51"/>
        <path d="m88 81 92-46-23 27 15-6-21 25m29-46 9 26 9-4 29 24m-13-10 34-23-8 16 32 17M33 87h294"/>
      </g>
    </svg>
    <h1>¿Cómo quieres comenzar?</h1>
    <p>Elige un punto de partida. Podrás cambiarlo sin perder tus datos.</p>
    <div className="cw-choices">{(['new','transcription'] as const).map(mode=>
      <button key={mode} onClick={()=>choose(mode)}>
        <svg viewBox="0 0 32 32" width="36" height="36" stroke="currentColor" fill="none" strokeWidth="1.6" aria-hidden="true">
          <path d={mode==='new'?'M6 3h13l7 7v19H6z M19 3v7h7M16 14v10m-5-5h10':
            'M16 9Q10 5 2 6v19q8-1 14 3 6-4 14-3V6q-8-1-14 3v19M6 12l6 1m-6 4 6 1m8-5 6-1m-6 6 6-1'}/>
        </svg>
        <strong>{modes[mode]}</strong>
        <span>{mode==='new'?'Da forma a un nuevo aventurero, desde su identidad hasta sus recursos.':
          'Traslada tu personaje actual con su experiencia, equipo y recursos disponibles.'}</span>
        <b aria-hidden="true">Elegir →</b>
      </button>)}</div>
    {live?<p>El borrador es temporal y puede perderse al cerrar esta pestaña.</p>:<p>Vista previa · El borrador es temporal y todavía no crea personajes.</p>}
  </section>
}

function Recovery({a,restore,discard,coordinator,finish,resume,onBusy,busy}:{busy:boolean;onBusy:(busy:boolean)=>void;finish?:Props['finish'];resume:(a:Attempt)=>void;coordinator?:Coordinator;a:Attempt;restore:()=>void;discard:()=>void}) {
  const [detail,setDetail] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(()=>{
    if (detail) title.current?.focus()
  },[detail])
  const {identity,mode} = a.draft
  const restricted = a.uncertain || (coordinator?!compatible(a.origin,coordinator.origin):a.origin.kind!=='preview')
  return <section className="cw-center">
    <h1 ref={title} tabIndex={-1}>{detail?'Consulta del borrador':'Tienes una ficha sin terminar'}</h1>
    <p>{modes[mode]} · Última modificación el {new Date(a.updated).toLocaleString('es-ES')}</p>
    <article>
      <h2>{identity.name?.trim() || 'Personaje sin nombre'}</h2>
      <p>{identity.race?.trim() || 'Raza por indicar'}</p>
      <p>Paso {steps.indexOf(a.step)+1} de 7 · {sections[a.step][0]} · {a.visited.length} visitados</p>
      {restricted && <p role="alert">{a.uncertain?'Hay una creación por comprobar.':'El contexto de la sesión ha cambiado.'} Solo puedes revisar esta copia.</p>}
      {detail && <>
        <strong>Solo lectura</strong>
        <p>{identity.biography?.trim() || 'Sin biografía'}</p>
        <Review step="review" draft={a.draft} report={inspectDraft(a.draft,a.id)}/>
        <ul>{steps.map(s=><li key={s}>{sections[s][0]} · {a.pending.includes(s)?'Pendiente':a.visited.includes(s)?'Visitado':'Sin visitar'}</li>)}</ul>
      </>}
      {restricted && coordinator && finish && a.origin.kind!=='preview' && (a.uncertain || detail) &&
        <CreationRecovery coordinator={coordinator} attempt={a} finish={finish} onBusy={onBusy} resume={resume}/>}
      {!restricted && <button className="primary" onClick={restore}>Recuperar borrador</button>}
      <button disabled={busy} ref={toggle} aria-expanded={detail} onClick={()=>{
        if (detail) toggle.current?.focus()
        setDetail(!detail)
      }}>{detail?'Volver a recuperación':'Revisar antes de continuar'}</button>
      {!detail && <button disabled={busy} className="danger" onClick={discard}>Descartar borrador</button>}
    </article>
  </section>
}

type Props = { coordinator?:Coordinator; finish?:(message:string)=>void; storage:ReturnType<typeof openDraft>; reopen:()=>void }
export function CharacterCreation({storage,reopen,coordinator,finish}:Props) {
  const {recovery}=storage
  const [a,setAttempt]=useState<Attempt>()
  const [checking,setChecking]=useState(false)
  const [left,setLeft]=useState(false)
  const [saved,setSaved]=useState(recovery.kind!=='unavailable')
  const [problem,setProblem]=useState('')
  const [issue,setIssue]=useState(storage.issue)
  const notice = issue==='conflict' ? 'Hay otra copia en esta pestaña. No se modificará. Tu edición sigue en memoria.' :
    issue==='uncertain' ? 'No se pudo verificar el descarte. Tu edición sigue en memoria. Puedes conservarla de nuevo o reintentar el descarte.' :
    issue==='failed' ? 'No se pudo eliminar el borrador. Puedes volver a intentarlo.' :
    issue==='unavailable' ? 'No se pudo comprobar el estado del borrador. Reinténtalo cuando vuelva el acceso.' : ''
  const dialog=useRef<HTMLDialogElement>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const meaningful=!!a && (recovery.kind==='ready' ||
    JSON.stringify(a.draft)!==JSON.stringify(createEmptyDraft(a.draft.mode)))
  const step=a?.uncertain?undefined:a?.step
  useEffect(()=>{
    const target=heading.current ?? (coordinator && document.querySelector<HTMLElement>('.cw h1'))
    if(target){target.setAttribute('tabindex','-1');target.focus({preventScroll:true})}
    window.scrollTo(0,0)
  },[step,left,coordinator])
  useEffect(()=>{
    if (left || saved || (!meaningful && !issue)) return
    const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
    window.addEventListener('beforeunload',warn)
    return ()=>window.removeEventListener('beforeunload',warn)
  },[left,saved,meaningful,issue])

  function change(next:Attempt) {
    const {checks}=inspectDraft(next.draft,next.id)
    const pending=next.pending.filter(s=>checks[s]==='pending'||checks[s]==='error')
    const latest={...next,pending,updated:new Date().toISOString()}
    setAttempt(latest)
    setSaved(storage.save(latest))
    setIssue(storage.issue)
  }
  function exit() {
    dialog.current?.close()
    if(coordinator) return reopen()
    setLeft(true)
  }
  function discard() {
    if (storage.discard()) return exit()
    setSaved(false)
    setIssue(storage.issue)
    setProblem('')
    if (!document.querySelector('dialog[open]')) dialog.current?.showModal()
  }
  function cancel() {
    if(checking)return
    if (!a && !issue) return exit()
    if (a && !meaningful && !issue) return discard()
    setProblem('')
    dialog.current?.showModal()
  }
  function keep(leave: boolean) {
    if (!a) return
    const verified=storage.save(a,{explicit:true})
    setSaved(verified)
    setIssue(storage.issue)
    if (verified && leave) return exit()
    setProblem(verified?'':'No se pudo comprobar la última edición.')
  }
  useEffect(()=>{
    function escape(e:KeyboardEvent) {
      if (e.key==='Escape' && !e.repeat && !left && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        cancel()
      }
    }
    window.addEventListener('keydown',escape)
    return ()=>window.removeEventListener('keydown',escape)
  })

  function panel() {
    if (left) return <section className="cw-center"><h1 tabIndex={-1} ref={heading}>Vista previa cerrada</h1>
      <button className="primary" onClick={reopen}>Abrir asistente</button></section>
    if (!a) {
      if (recovery.kind==='ready') return <Recovery busy={checking} onBusy={setChecking} resume={change} finish={finish} coordinator={coordinator} a={recovery.attempt}
        restore={()=>setAttempt(recovery.attempt)}
        discard={()=>dialog.current?.showModal()}/>
      if (recovery.kind!=='absent' && recovery.kind!=='unavailable') return <section className="cw-center">
        <h1>No se pudo recuperar la ficha</h1><p role="alert">{warning[recovery.kind]} Se conserva hasta que decidas descartarlo.</p>
        <button className="danger" onClick={()=>dialog.current?.showModal()}>Descartar borrador</button>
      </section>
      return <>{!saved && <p role="alert">{warning.unavailable}</p>}
        <ModeSelection live={!!coordinator} choose={mode=>change(startAttempt(mode,coordinator?.origin??{kind:'preview'},coordinator?.id))}/></>
    }
    if(a.uncertain && coordinator && finish) return <section className="cw-center">
      <h1 tabIndex={-1} ref={heading}>Hay una creación pendiente de comprobación</h1>
      <p role="alert">No hemos podido confirmar el resultado. No se repetirá automáticamente.</p>
      <CreationRecovery coordinator={coordinator} attempt={a} finish={finish} onBusy={setChecking} resume={change}/>
    </section>
    const report=inspectDraft(a.draft,a.id)
    const index=steps.indexOf(a.step)
    const go=(s:Step,defer=false)=>{if (s!==a.step) change(navigate(a,s,defer))}
    return <div className="cw-layout">
      <Navigation a={a} go={go} checks={Object.fromEntries(a.visited.map(s=>[s,report.checks[s]]))}/>
      <section className="cw-work">
        <div className="cw-meta"><strong>{modes[a.draft.mode]}</strong>
          <span role="status" data-saved={saved}>{saved?'✓ Borrador guardado en esta pestaña':notice || memory}</span>
        </div>
        {issue==='uncertain' && <p><button data-restore onClick={()=>keep(false)}>Conservar de nuevo en esta pestaña</button></p>}
        <h1 tabIndex={-1} ref={heading}>{sections[a.step][0]}</h1>
        <p>{sections[a.step][1]}</p>
        {a.step==='review'?<article>
          <h2>{a.draft.identity.name?.trim()||'Personaje sin nombre'}</h2>
          <Review step="review" draft={a.draft} report={report} go={go}/>
        </article>:<Forms key={a.step} step={a.step} draft={a.draft} report={report} update={draft=>change({...a,draft})}/>}
        <footer>
          <button onClick={()=>index?go(steps[index-1]):cancel()}>← Atrás</button>
          {index===6 && coordinator && finish && <CreationConfirmation coordinator={coordinator}
            valid={report.result.ok} saved={saved} attempt={a} finish={finish}
            unsaved={()=>setSaved(false)} interrupted={()=>setAttempt({...a,uncertain:true})}/>}
          {index<6 && <button className="primary"  onClick={()=>go(steps[index+1])}>Continuar →</button>}
          {index<6 && <button className="later" onClick={()=>go(steps[index+1],true)}>Completar después</button>}
          {index<6 && a.visited.includes('review') && <button onClick={()=>go('review')}>Volver a revisión</button>}
        </footer>
      </section>
    </div>
  }
  return <main className="cw">
    <header><strong>UROBOROS</strong><span>Crear personaje</span>
      {!left && <button disabled={checking} onClick={cancel}>Cancelar</button>}
    </header>
    {!left && !a && notice && <p role="alert">{notice}</p>}
    {panel()}
    <dialog ref={dialog} aria-labelledby="cw-question" onClose={()=>setProblem('')}>
      <h2 id="cw-question">{a?'¿Quieres salir de la creación?':'¿Descartar este borrador?'}</h2>
      {!notice && <p>{a?(saved?'La copia temporal pertenece a esta pestaña. Puede perderse al cerrarla.':memory):
        coordinator?'Esta acción elimina la copia temporal de esta pestaña.':'Esta acción elimina la copia temporal de la vista previa.'}</p>}
      {(notice || problem) && <p role="alert">{notice || problem}</p>}
      <button className="primary" onClick={()=>dialog.current?.close()}>{a?'Seguir editando':'Cancelar'}</button>
      {a && issue!=='conflict' && <button onClick={()=>keep(true)}>{saved?'Conservar borrador y salir':'Reintentar conservar y salir'}</button>}
      {issue==='conflict' ?
        <button className="danger" onClick={exit}>Salir sin guardar mi copia en memoria</button> :
        <button className="danger" onClick={discard}>{issue==='uncertain'?'Reintentar descarte':'Descartar borrador'}</button>}
    </dialog>
  </main>
}
