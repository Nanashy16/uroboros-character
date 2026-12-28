import {useRef,useState} from 'react'
import type {Coordinator} from '../../application/creation/coordinator'
import type {Attempt} from '../../application/creation/temporary'

const messages={
  retired:'Este identificador ya no está disponible. Se conserva el borrador y no se puede repetir la creación con este identificador.',
  unreadable:'No se pudo comprobar el estado de los personajes. Repite la lectura.',
  conflict:'El identificador no coincide con una ficha recuperable. La copia sigue protegida.',
  inactive:'Hay una ficha coincidente sin seleccionar. Vuelve al selector para revisarla.',
  match:'La ficha activa coincide. No podemos acreditar la autoría de la operación. Puedes abrirla sin volver a crearla.',
  absent:'No se ha encontrado la ficha. Puedes autorizar la revisión con la sesión actual. Se conservará el identificador y deberás confirmar de nuevo.',
  changed:'La sesión ha cambiado o hay cambios pendientes. Conserva la copia y vuelve a comprobar la sesión.',
  failed:'No se pudo abrir la ficha coincidente. Comprueba de nuevo el resultado.',
}
type Props={
  coordinator:Coordinator
  attempt:Attempt
  finish:(message:string)=>void
  resume:(a:Attempt)=>void
  onBusy:(value:boolean)=>void
}

export function CreationRecovery({coordinator,attempt,finish,resume,onBusy}:Props){
  const [status,setStatus]=useState<keyof typeof messages>()
  const [busy,setBusy]=useState(false)
  const lock=useRef(false)
  const root=useRef<HTMLDivElement>(null)
  async function run(action:'inspect'|'open'|'review'){
    if(lock.current)return
    lock.current=true
    onBusy(true)
    setBusy(true)
    try{
      if(action==='inspect')setStatus(await coordinator.inspect(attempt))
      if(action==='open'){
        const ok=await coordinator.openExisting(attempt)
        if(!root.current)return
        if(ok)finish(coordinator.storage.discard()?'Ficha recuperada.':'Ficha recuperada. No se pudo retirar la copia temporal.')
        else setStatus('failed')
      }
      if(action==='review'){
        const next=await coordinator.reviewAgain(attempt)
        if(!root.current)return
        if(next)resume(next)
        else setStatus('changed')
      }
    } finally {lock.current=false;setBusy(false);onBusy(false)}
  }
  return <div ref={root}>
    <p role="status">{busy?'Comprobando…':status && messages[status]}</p>
    <button disabled={busy} onClick={()=>run('inspect')}>Comprobar resultado</button>
    {status==='match' && <button disabled={busy} onClick={()=>run('open')}>Abrir ficha coincidente</button>}
    {status==='absent' && <button disabled={busy} onClick={()=>run('review')}>Autorizar revisión en la sesión actual</button>}
  </div>
}
