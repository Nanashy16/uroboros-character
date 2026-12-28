import {useRef, useState} from 'react'
import type {Coordinator} from '../../application/creation/coordinator'
import type {Attempt} from '../../application/creation/temporary'
import type {RepositoryError} from '../../application/persistence/repository-errors'

function explain(error:RepositoryError) {
  switch(error.code) {
    case 'REVISION_CONFLICT': return 'Tu personaje anterior ha cambiado. Vuelve a la sesión para resolver el conflicto.'
    case 'INVALID_STATE': return 'La selección ha cambiado o el personaje anterior ya no está disponible. Revisa la sesión.'
    case 'NOT_FOUND': return 'El personaje anterior ya no está disponible.'
    case 'DUPLICATE_ID': return 'Este identificador está ocupado o retirado. Comprueba tus personajes antes de continuar.'
    case 'STORAGE_ERROR':
      return error.cause instanceof DOMException && error.cause.name==='QuotaExceededError'
        ? 'No hay suficiente espacio disponible. Libera espacio y vuelve a intentarlo.'
        : 'No podemos acceder al almacenamiento local. Vuelve a intentarlo.'
    default: return 'No se ha podido crear el personaje. Revisa los datos.'
  }
}

type Props={
  coordinator:Coordinator
  attempt:Attempt
  valid:boolean
  saved:boolean
  finish:(message:string)=>void
  interrupted:()=>void
  unsaved:()=>void
}

export function CreationConfirmation({coordinator,attempt,valid,saved,finish,interrupted,unsaved}:Props){
  const dialog=useRef<HTMLDialogElement>(null)
  const lock=useRef(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [memory,setMemory]=useState(false)
  const name=attempt.draft.identity.name?.trim()
  async function submit(){
    if(lock.current || !dialog.current?.open) return
    lock.current=true
    setBusy(true)
    setError('')
    try {
      const result=await coordinator.submit(attempt,memory)
      if(!dialog.current) return
      if(coordinator.snapshot().code==='STORAGE_ERROR' && (result.status==='drain'||result.status==='blocked')){
        setError('No se pudieron guardar o comprobar los últimos cambios. Reintenta la operación anterior antes de confirmar.')
        return
      }
      switch(result.status){
        case 'created':
          finish(coordinator.storage.discard() ? '✓ '+name+' se ha creado correctamente.' :
            'El personaje está creado. No se pudo retirar la copia temporal.')
          return
        case 'uncertain':
        case 'closed':
          dialog.current.close()
          interrupted()
          return
        case 'memory':
          unsaved()
          setMemory(true)
          setError('No se pudo proteger el intento en esta pestaña. Confirma de nuevo para continuar.')
          break
        case 'collision': setError('No se pudo verificar la copia temporal. Revisa el borrador antes de continuar.'); break
        case 'invalid': setError('Hay datos que debes corregir.'); break
        case 'drain': setError('No se pudieron guardar los últimos cambios. Resuelve el guardado anterior.'); break
        case 'blocked': setError('Debemos volver a comprobar la sesión. Espera o vuelve al origen para resolver el conflicto.'); break
        case 'aborted': setError(explain(result.error))
      }
    } finally {
      lock.current=false
      setBusy(false)
    }
  }
  return <>
    <button className="primary" disabled={!valid} onClick={()=>{
      setError('')
      setMemory(!saved)
      dialog.current?.showModal()
    }}>Crear personaje</button>
    <dialog ref={dialog} aria-labelledby="create-title" onCancel={e=>{if(lock.current)e.preventDefault()}}>
      <h2 id="create-title">¿Crear a {name}?</h2>
      <p>El personaje se guardará en este navegador y pasará a ser tu personaje activo.</p>
      {attempt.origin.kind==='selected' && <p>Tu personaje anterior permanecerá guardado.</p>}
      <p>Puedes cambiar de personaje posteriormente desde el selector.</p>
      {memory && <p role="alert">El borrador solo está en memoria. Si recargas o cierras esta pestaña, puedes perder el intento y no podremos garantizar su recuperación.</p>}
      {error && <p role="alert">{error}</p>}
      <p role="status">{busy?'Creando personaje… Estamos guardando tu ficha. Espera hasta que termine la operación.':''}</p>
      <button disabled={busy} onClick={()=>dialog.current?.close()}>Volver a revisar</button>
      {error && coordinator.snapshot().code==='STORAGE_ERROR' &&
        <button disabled={busy} onClick={()=>{coordinator.retry();setError('')}}>Reintentar operación anterior</button>}
      <button disabled={busy} className="primary"  onClick={submit}>{memory?'Confirmar creación con borrador en memoria':'Confirmar creación'}</button>
    </dialog>
  </>
}
