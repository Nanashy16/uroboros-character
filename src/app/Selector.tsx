import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import './selector.css'
import type { useTrash } from './useTrash'
import { Details, TrashPanel, type Manage } from './TrashPanel'
import { ordered, orderedTrash, identity, nameOf } from '../application/selection'
import type { CharacterRecord } from '../application/persistence/character-record'
import type { RepositoryError } from '../application/persistence/repository-errors'
import { createIndexedDbCharacterRepository } from '../infrastructure/local/character-repository'

const repository = createIndexedDbCharacterRepository()

function message(error: unknown) {
  switch ((error as RepositoryError)?.code) {
    case 'INVALID_DATA': return 'Hay datos dañados. Se conservan sin reparar.'
    case 'NOT_FOUND': return 'El personaje ya no existe.'
    case 'INVALID_STATE': return 'La selección ha cambiado o la ficha ya no está disponible.'
    case 'REVISION_CONFLICT': return 'Otra sesión ha modificado la ficha.'
    default: return 'No se pudo acceder al almacenamiento local.'
  }
}

type Props = {
  flow: ReturnType<typeof useTrash>
  review: () => void
  returnReview: boolean
  files: () => void
  restoreFiles: boolean
  imported?: string
  create?: () => void
  active?: string
  close?: () => void
  choose: (id: string) => Promise<boolean>
  refresh?: () => void
}

export default function Selector({review, returnReview, active, close, choose, refresh, create, flow, files, restoreFiles, imported}: Props) {
  const [fromReview] = useState(returnReview)
  const [returnToFiles] = useState(restoreFiles)
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const {notice}=flow
  const [trash,setTrash] = useState(!!notice?.bin)
  const [recoverable,setRecoverable] = useState(false)
  function view(bin: boolean) {
    setRows(undefined)
    setError('')
    flow.clear()
    setTrash(bin)
    setVersion(n=>n+1)
  }
  const [version, setVersion] = useState(0)
  const [rows, setRows] = useState<CharacterRecord[]>()
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const node = dialog.current
    node?.showModal()
    if (fromReview) document.querySelector<HTMLButtonElement>('[data-review]')?.focus()
    else if (returnToFiles) document.querySelector<HTMLButtonElement>('[data-files]')?.focus()
    else node?.querySelector<HTMLButtonElement>('header button')?.focus()
    return () => node?.close()
  }, [returnToFiles, fromReview])
  useLayoutEffect(()=>{
    if(!notice) {
      if (returnToFiles && imported && rows && !trash) {
        Array.from(document.querySelectorAll<HTMLButtonElement>('[data-open]'))
          .find(button => button.dataset.id === imported)?.focus()
      }
      if(error && (dialog.current || (returnToFiles && imported))) document.getElementById('selector-title')?.focus()
      return
    }
    const id=notice.focus ?? notice.restore
    const control=notice.restore?'[data-open]':trash?'[data-delete]':'[data-move]'
    const target=id && Array.from(document.querySelectorAll<HTMLElement>(control)).find(el=>el.closest<HTMLElement>('[data-id]')?.dataset.id===id)
    const heading=document.getElementById('selector-title')
    if(target) target.focus()
    else heading?.focus()
  },[notice,rows,trash,error,returnToFiles,imported])
  useEffect(() => {
    let live = true
    // El primer efecto de StrictMode puede quedar anulado antes de abrir IndexedDB.
    queueMicrotask(() => {
      if (!live) return
      repository.list(trash?'trash':'active').then(async records => {
        const recover = !trash && !records.length && (await repository.list('trash')).length>0
        if (!live) return
        setRecoverable(recover)
        setRows(trash?orderedTrash(records):ordered(records, active))
      }).catch(reason => {
        if (live) setError(message(reason))
      })
    })
    return () => { live = false }
  }, [active, version, trash])

  function dismiss() {
    dialog.current?.close()
    close?.()
  }

  async function pick(id: string) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try {
      if (await choose(id)) {flow.clear();dismiss()}
      else if (close) dismiss()
      else setError('No se pudo cambiar de ficha. Actualiza la selección.')
    } catch (reason) {
      setError(message(reason))
      setRows(undefined)
      setVersion(n => n + 1)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  const act: Manage = (operation,row) => {
    if (!lock.current) flow.manage(operation,row)
  }
  const content = <>
    <header>
      <h2 tabIndex={-1} id="selector-title">{trash?'Papelera':'Disponibles'}</h2>
      {close && !trash ? <div role="toolbar" aria-label="Personajes. Usa las flechas izquierda y derecha"
        onKeyDown={event => {
          if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
          event.preventDefault()
          const buttons = event.currentTarget.querySelectorAll('button')
          const index = Array.from(buttons).indexOf(event.target as HTMLButtonElement)
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
            (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length
          buttons[next].focus()
        }}>
        <button disabled={busy} onClick={dismiss}>Cerrar</button>
        <span aria-hidden="true">↔</span>
        <button tabIndex={-1} data-files disabled={busy} onClick={files}>Archivos</button>
        <button tabIndex={-1} data-review disabled={busy} onClick={review}>Revisar datos locales</button>
      </div> : close ? <button disabled={busy} onClick={dismiss}>Cerrar</button> :
        !trash && <><button data-files disabled={busy} onClick={files}>Archivos</button>
          <button data-review disabled={busy} onClick={review}>Revisar datos locales</button></>}
    </header>
    {notice?.text && !error && <div className="outcome" role={notice.alert?'alert':'status'}>
      {notice.text}
      {notice.moved && <button data-see onClick={()=>view(true)}>Ver papelera</button>}
    </div>}
    {error && <p role="alert">
      {returnToFiles && imported && !trash && !notice && 'Copia creada. Lista sin actualizar. '}
      {notice?.confirmed?'El cambio se ha guardado, pero no se ha podido actualizar la lista. ':''}{error}</p>}
    <div role="status">{busy ? 'Cambiando de personaje…' :
      !rows && !error ? 'Consultando fichas…' :
      rows?.length === 0 ? trash ? 'La papelera está vacía.' : 'No hay personajes disponibles.' : ''}</div>
    {!trash && !rows?.length && rows && <p>{recoverable?
      'Puedes crear un personaje nuevo o recuperar uno de la papelera.':
      'La papelera también está vacía. Crea un personaje para empezar.'}</p>}
    {(error || !active) && <button disabled={busy} onClick={() => {
      // Sin ficha, App muestra la carga y remonta la lista tras recover.
      if (refresh && !trash && !error) return refresh()
      document.getElementById('selector-title')?.focus()
      setRows(undefined)
      setError('')
      setVersion(n => n + 1)
    }}>{notice?.confirmed?'Actualizar lista':'Actualizar'}</button>}
    {error && trash && <button data-review onClick={review}>Revisar datos locales</button>}
    {trash ? rows && <TrashPanel rows={rows} disabled={busy} manage={act}/> :
      <div className="cards available">
        {rows?.map(row=>(
        <article key={row.character.id} aria-label={identity(row)}>
          <button data-open data-restored={notice?.restore===row.character.id || imported===row.character.id} data-id={row.character.id}
            disabled={busy} aria-current={row.character.id===active}
            aria-label={(row.character.id===active?'Volver a ':'Abrir ')+identity(row)}
            onClick={()=>void pick(row.character.id)}>
            <strong>{nameOf(row)}</strong>
            <b>{row.character.id===active?'Activo · Volver':imported===row.character.id?'Copia · Abrir':notice?.restore===row.character.id?'Restaurado · Abrir':'Abrir'}</b>
            {row.character.identity.race && <span>{row.character.identity.race}</span>}
            <small onClick={e=>e.stopPropagation()}>ID · <bdi>{row.character.id}</bdi></small>
          </button>
          <div className="card-detail">
            <Details row={row} showId={false}/>
            <span data-move data-id={row.character.id} role="button" aria-disabled={busy} tabIndex={busy?-1:0}
              aria-label={'Enviar a la papelera a '+identity(row)} onClick={()=>act('move',row)}
              onKeyDown={e=>{
                if(e.key==='Enter'||e.key===' '){
                  e.preventDefault()
                  if(!e.repeat) act('move',row)
                }
              }}>Enviar a la papelera</span>
          </div>
        </article>
        ))}
      </div>}
    <div className="switch-view">
      <button disabled={busy} data-view onClick={()=>view(!trash)}>
        {trash?'Volver a disponibles':recoverable?'Abrir papelera':'Papelera'}
      </button>
    </div>
    {create && <button className="create-entry" disabled={busy} onClick={create}>＋ Crear personaje</button>}
  </>
  return close ? <dialog className="selector" ref={dialog} aria-labelledby="selector-title"
    onKeyDown={e=>{
      if(e.key!=='Tab') return
      const items=e.currentTarget.querySelectorAll<HTMLElement>('button:enabled:not([tabindex="-1"]),[role=button][tabindex="0"]')
      const first=items[0],last=items[items.length-1]
      if(!first || document.activeElement===(e.shiftKey?first:last) ||
        (e.shiftKey && (document.activeElement?.id==='selector-title' || document.activeElement?.matches('header [data-files],header [data-review]')))){
        e.preventDefault()
        const target=e.shiftKey?last:first
        target?.focus()
      }
    }}
    onCancel={event => { event.preventDefault(); if (!lock.current) dismiss() }}>{content}</dialog>
    : <section className="selector" aria-labelledby="selector-title">{content}</section>
}
