import { useLayoutEffect, useRef, useState } from 'react'
import type { createSession } from '../application/session'
import type { CreationGuard } from '../application/trash-coordinator'
import { productionKey } from '../application/creation/coordinator'
import { openScopedDraft } from '../application/creation/temporary'
import { nameOf } from '../application/selection'
import { createIndexedDbCharacterRepository, localTrash } from '../infrastructure/local/character-repository'
import type { Manage } from './TrashPanel'

type Session = ReturnType<typeof createSession>
type Manager = ReturnType<Session['trash']>
type Intent = Parameters<Manager['confirm']>[0]
type Result = Awaited<ReturnType<Manager['confirm'] | Manager['retryInspection']>>
type Ticket = { manager: Manager; intent: Intent }
export type Notice = {
  text?: string; alert?: boolean; bin?: boolean; moved?: boolean
  restore?: string; focus?: string; confirmed?: boolean
}
type Panel =
  | { phase: 'preparing' | 'saving' | 'reading' }
  | { phase: 'ready'; intent: Intent; last: boolean; related: boolean }
  | { phase: 'retry'; text: string; confirmed: boolean }

const draft = () => openScopedDraft(()=>window.sessionStorage,productionKey).recovery
const unavailable = 'No se pudo comprobar el estado de creación. Revisa el borrador y el acceso al almacenamiento de esta pestaña.'
const blocked = 'La sesión ha cambiado o hay otra operación en curso. Revisa la ficha antes de continuar.'
const issues = {
  blocked, stale:'La ficha o la selección ha cambiado. Revisa la lista actualizada antes de continuar.',
  invalid:'No se puede identificar la ficha. Actualiza la lista.',
  drain:'No se pudieron guardar los últimos cambios. Resuelve el guardado antes de continuar.',
  unreadable:'No se pudo comprobar la ficha. Vuelve a consultar la lista.',
}

function rejection(result: {status: keyof typeof issues; view?: {target: {state: string}}}, bin: boolean) {
  if(result.status!=='stale') return issues[result.status]
  const state=result.view?.target.state
  const reason=state==='retired'?'El identificador está retirado.':
    state==='collision'||state==='invalid-mark'?'La identidad es incoherente. Se han conservado los datos.':
    state==='trash'&&!bin?'La ficha ya está en la papelera.':
    state==='available'&&bin?'La ficha vuelve a estar disponible.':''
  return reason?'El estado ha cambiado. '+reason:issues.stale
}

function explain(result: Extract<Result,{check:string}>) {
  const saved=result.status==='confirmed'
  const prefix=saved?'El cambio se ha guardado. ':'No podemos confirmar todavía el resultado. '
  switch(result.check){
    case 'unchanged': return 'El estado anterior se conserva. Revisa la ficha antes de iniciar otra operación.'
    case 'compatible': return 'El estado actual coincide con el cambio solicitado. No se puede determinar quién lo realizó.'
    case 'subsequent': return (saved?'El cambio se ha guardado. ':'')+'El estado ha vuelto a cambiar. Se muestra la selección actual.'
    case 'missing': return prefix+'No se encuentra la ficha y no consta su retirada. Comprueba el estado antes de continuar.'
    case 'inconsistent': return prefix+'Los datos de la ficha o la selección son incoherentes. Comprueba el estado.'
    case 'closed': return 'La sesión se ha cerrado. Vuelve a abrir la aplicación para consultar el estado.'
    case 'unreadable': return saved?'El cambio se ha guardado, pero no se ha podido actualizar la lista.':
      prefix+'Comprueba el estado antes de continuar.'
  }
}

// Vive junto a la sesión en App. El selector puede desmontarse incluso antes de que termine confirm.
export function useTrash(session: Session, wizard: boolean, show: () => void) {
  const current=useRef<Ticket | null>(null)
  const busy=useRef(false)
  const cancelled=useRef(false)
  const alive=useRef(false)
  const creating=useRef(wizard)
  const [panel,setPanel]=useState<Panel>()
  const [notice,setNotice]=useState<Notice>()
  useLayoutEffect(()=>{creating.current=wizard},[wizard])
  useLayoutEffect(()=>{
    alive.current=true
    return ()=>{alive.current=false}
  },[])
  const guard: CreationGuard=()=>{
    if(creating.current) return 'open'
    const recovery=draft()
    if(recovery.kind==='ready') return recovery.attempt.uncertain?'uncertain':'idle'
    return recovery.kind==='absent'?'idle':'unknown'
  }
  function finish(next: Notice){
    current.current=null
    busy.current=false
    if(!alive.current) return
    setPanel(undefined)
    setNotice(next)
    show()
  }
  function cancel(){
    if(panel?.phase==='preparing'){
      cancelled.current=true
      return
    }
    const ticket=current.current
    if(!ticket || busy.current || panel?.phase!=='ready') return
    const {command}=ticket.intent
    ticket.manager.cancel(ticket.intent)
    finish({bin:command.operation==='delete',focus:command.id})
  }
  async function submit(ticket: Ticket, retry=false){
    if(current.current!==ticket || busy.current) return
    busy.current=true
    setPanel({phase:retry?'reading':'saving'})
    const {manager,intent}=ticket
    const {operation,id}=intent.command
    const bin=operation!=='move'
    const result=await (retry?manager.retryInspection(intent):manager.confirm(intent))
    if(!alive.current || current.current!==ticket) return
    if('check' in result){
      const confirmed=result.status==='confirmed'
      if(result.retryable){
        busy.current=false
        setPanel({phase:'retry',text:explain(result),confirmed})
        return
      }
      if(!confirmed || result.check!=='compatible')
        return finish({text:explain(result),alert:!confirmed,bin,confirmed})
      const name=nameOf(intent.record)
      if(operation==='restore') return finish({confirmed,restore:id,
        text:name+' vuelve a estar disponible.'+(intent.command.active?' Tu personaje activo se mantiene.':'')})
      if(operation==='delete') return finish({confirmed,bin,text:name+' se ha eliminado definitivamente.'})
      return finish({confirmed,moved:true,text:name+' se ha enviado a la papelera.'})
    }
    if('error' in result){
      const reason=result.error
      const text=result.status==='aborted'?
        (reason.code==='STORAGE_ERROR' && reason.cause instanceof DOMException && reason.cause.name==='QuotaExceededError'?
          'No hay espacio suficiente. No se completó el cambio.':'La operación se interrumpió. No se guardó el cambio.'):
        reason.code==='NOT_FOUND'?'No se encuentra la ficha. Se ha rechazado el cambio.':
        reason.code==='INVALID_DATA'?'Los datos son incoherentes. No se ha modificado la ficha.':
        reason.code==='STORAGE_ERROR'?'No se pudo acceder al almacenamiento local. No se inició el cambio.':
        'Se rechazó el cambio. La ficha o la selección ya no coincide.'
      return finish({text,alert:true,bin})
    }
    // Si resume está comprobando la misma intención, confirm devuelve
    // blocked sin consumirla. Liberarla antes de retirar el diálogo.
    if(result.status==='blocked' && !retry) manager.cancel(intent)
    finish({text:rejection(result,bin),alert:true,bin})
  }
  const manage: Manage=async(operation,row)=>{
    if(busy.current || current.current) return
    const bin=operation!=='move'
    const state=guard()
    if(state!=='idle'){
      setNotice({bin,alert:true,text:state==='unknown'?unavailable:
        'Comprueba primero la creación pendiente desde Crear personaje.'})
      return
    }
    busy.current=true
    cancelled.current=false
    setPanel({phase:'preparing'})
    const manager=session.trash(localTrash(),guard)
    const id=row.character.id
    const prepared=await manager.prepare({operation,id,revision:row.revision})
    if(prepared.status!=='ready') return finish({bin,alert:true,text:rejection(prepared,bin)})
    const {intent}=prepared
    if(operation!=='delete' && intent.command.revision===Number.MAX_SAFE_INTEGER){
      manager.cancel(intent)
      return finish({bin,alert:true,text:'No se puede incrementar la revisión de esta ficha. Se conserva sin cambios.'})
    }
    const ticket={manager,intent}
    current.current=ticket
    let last=false
    if(operation==='move'){
      try {
        const rows=await createIndexedDbCharacterRepository().list('active')
        last=rows.length===1 && rows[0].character.id===id && rows[0].revision===intent.command.revision
      } catch { /* sin evidencia, no afirmar que sea el último */ }
    }
    if(!alive.current) return void manager.cancel(intent)
    if(cancelled.current){
      manager.cancel(intent)
      return finish({bin,focus:id})
    }
    busy.current=false
    if(operation==='restore') return submit(ticket)
    const recovery=draft()
    const source=recovery.kind==='ready'?recovery.attempt.origin:null
    setPanel({phase:'ready',intent,last,related:!!source && 'id' in source && source.id===id})
  }
  return {guard,hasDraft:()=>draft().kind!=='absent',panel,notice,manage,cancel,clear:()=>setNotice(undefined),
    submit:()=>{
      const ticket=current.current
      if(ticket && (panel?.phase==='retry' || panel?.phase==='ready'))
        void submit(ticket,panel.phase==='retry')
    }}
}
