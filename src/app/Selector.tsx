import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ordered } from '../application/selection'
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
  create?: () => void
  active?: string
  close?: () => void
  choose: (id: string) => Promise<boolean>
  refresh?: () => void
}

export default function Selector({active, close, choose, refresh, create}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(0)
  const [rows, setRows] = useState<CharacterRecord[]>()
  const [error, setError] = useState('')
  useLayoutEffect(() => {
    const node = dialog.current
    node?.showModal()
    return () => node?.close()
  }, [])
  useEffect(() => {
    let live = true
    // El primer efecto de StrictMode puede quedar anulado antes de abrir IndexedDB.
    queueMicrotask(() => {
      if (!live) return
      repository.list('active').then(records => {
        if (live) setRows(ordered(records, active))
      }, reason => {
        if (live) setError(message(reason))
      })
    })
    return () => { live = false }
  }, [active, version])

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
      if (await choose(id)) dismiss()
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

  const content = <>
    <header>
      <h2 id="selector-title">Personajes</h2>
      {close && <button disabled={busy} onClick={dismiss}>Cerrar</button>}
    </header>
    {error && <p role="alert">{error}</p>}
    <div role="status">{busy ? 'Cambiando de personaje…' :
      !rows && !error ? 'Consultando fichas…' :
      rows?.length === 0 ? 'No hay personajes disponibles en este dispositivo.' : ''}</div>
    {(error || !active) && <button disabled={busy} onClick={() => {
      // Sin ficha, App muestra la carga y remonta la lista tras recover.
      if (refresh) return refresh()
      setRows(undefined)
      setError('')
      setVersion(n => n + 1)
    }}>Actualizar</button>}
    <div className="cards">
      {rows?.map(({character:c, updatedAt}) => (
        <button key={c.id} disabled={busy} aria-current={c.id === active}
          onClick={() => void pick(c.id)}>
          <strong>{c.identity.name || 'Sin nombre'}</strong>
          <span>{c.identity.race} · Modificado el {new Date(updatedAt).toLocaleString('es-ES')}</span>
          <small>ID · {c.id}</small>
          <b>{c.id === active ? 'Activo · Volver' : 'Seleccionar'}</b>
        </button>
      ))}
    </div>
    {create && <button className="create-entry" disabled={busy} onClick={create}>＋ Crear personaje</button>}
  </>
  return close ? <dialog className="selector" ref={dialog} aria-labelledby="selector-title"
    onCancel={event => { event.preventDefault(); if (!lock.current) dismiss() }}>{content}</dialog>
    : <section className="selector" aria-labelledby="selector-title">{content}</section>
}
