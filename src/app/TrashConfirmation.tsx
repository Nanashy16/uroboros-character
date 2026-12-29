import { useLayoutEffect, useRef, useState } from 'react'
import { nameOf } from '../application/selection'
import { Details } from './TrashPanel'
import type { useTrash } from './useTrash'

export default function TrashConfirmation({flow}: {flow: ReturnType<typeof useTrash>}) {
  const dialog=useRef<HTMLDialogElement>(null)
  const [accepted,setAccepted]=useState(false)
  const {panel,cancel,submit}=flow
  useLayoutEffect(()=>{
    const node=dialog.current!
    node.showModal()
    return ()=>node.close()
  },[])
  useLayoutEffect(()=>{
    const node=dialog.current!
    const focus=node.querySelector<HTMLElement>('button:enabled') ?? node.querySelector<HTMLElement>('h2')
    focus?.focus({preventScroll:true})
    node.scrollTop=0
  },[panel?.phase])
  if(!panel) return null
  const ready=panel.phase==='ready'?panel:null
  const permanent=ready?.intent.command.operation==='delete'
  const row=ready?.intent.record
  return <dialog ref={dialog} className="selector trash-confirm" aria-labelledby="trash-title"
    aria-describedby="trash-description" onCancel={event=>{event.preventDefault();cancel()}}
    onMouseDownCapture={event=>{
      // El navegador mueve el foco antes del click. Conservarlo en la segunda presión.
      if(event.button===0 && event.detail>1) event.preventDefault()
    }}
    onClickCapture={event=>{
      // El segundo clic puede caer sobre Cancelar al sustituir la lista.
      if(event.detail>1){event.preventDefault();event.stopPropagation()}
    }}
    onKeyDown={event=>{
      if(event.key==='Escape'){
        event.preventDefault()
        if(!event.repeat) cancel()
        return
      }
      if(event.key==='Tab'){
        const controls=dialog.current!.querySelectorAll<HTMLElement>('button:enabled,input:enabled')
        if(!controls.length) return event.preventDefault()
        const first=controls[0],last=controls[controls.length-1]
        if(document.activeElement===(event.shiftKey?first:last)){
          event.preventDefault()
          const target=event.shiftKey?last:first
          target.focus()
        }
      }
      if((event.key==='Enter'||event.key===' ') && event.repeat) event.preventDefault()
    }}>
    <h2 tabIndex={-1} id="trash-title">{row?permanent?'Eliminar definitivamente a '+nameOf(row):
      '¿Enviar a '+nameOf(row)+' a la papelera?':panel.phase==='retry'?'Comprobar el cambio':'Gestión de personajes'}</h2>
    {ready && row ? <>
      <div>
        <Details row={row}/>
        <small>UTC · {row.deletedAt ?? row.updatedAt}</small>
      </div>
      <div id="trash-description">
        {permanent?<p className="warning">Perderás todos los datos de este personaje, incluyendo su inventario, habilidades y progresión.
          No podrás restaurarlo desde UROBOROS.</p>:<>
          <p>Podrás restaurar este personaje posteriormente desde la papelera.</p>
          {ready.intent.command.active?.id===row.character.id && <p>Este es tu personaje activo. Su ficha se cerrará.</p>}
          {ready.last && <p>Es el último personaje disponible.</p>}
        </>}
        {ready.related && <p>Hay un borrador vinculado a esta ficha. Su origen podría dejar de ser compatible.</p>}
      </div>
      {permanent && <label><input aria-describedby="trash-description" type="checkbox" checked={accepted}
        onChange={event=>setAccepted(event.target.checked)}/>Entiendo que esta acción es irreversible.</label>}
      <div className="row-actions">
        <button data-cancel onClick={cancel}>Cancelar</button>
        <button data-confirm disabled={permanent && !accepted} className={permanent?'danger permanent':'danger'}
          onKeyDown={e=>{if(e.key==='Enter') e.preventDefault()}}
          onClick={e=>{if(e.detail<2 && (!permanent||accepted)) submit()}}>
          {permanent?'Eliminar definitivamente':'Enviar a la papelera'}</button>
      </div>
    </>:panel.phase==='retry'?<>
      <p role="alert" id="trash-description">{panel.text}</p>
      <button data-check onClick={submit}>{panel.confirmed?'Actualizar lista':'Comprobar estado'}</button>
    </>:<><p id="trash-description" role="status">{panel.phase==='preparing'?'Guardando y comprobando la ficha…':
      panel.phase==='reading'?'Comprobando el estado guardado…':'Procesando el cambio…'}</p>
      {panel.phase==='preparing' && <button onClick={cancel}>Cancelar</button>}</>}
  </dialog>
}
