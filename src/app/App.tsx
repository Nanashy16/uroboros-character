import { useRef, useEffect, useState, useSyncExternalStore } from 'react'

import '../styles/App.css'

import PlayPage from '../pages/PlayPage'
import CharacterPage from '../pages/CharacterPage'
import AbilitiesPage from '../pages/AbilitiesPage'
import EquipmentPage from '../pages/EquipmentPage'

import { createSession } from '../application/session'
import { wololo } from '../fixtures/wololo'

import Selector from './Selector'
import { loadSession, saveSession, selectSession } from '../infrastructure/local/character-repository'

const errors = {
  INVALID_DATA: 'Los datos no son válidos. Se han conservado sin reparar.',
  INVALID_STATE: 'La selección ha cambiado o ya no está disponible.',
  DUPLICATE_ID: 'Ya existe ese identificador. No se creó la copia.',
  NOT_FOUND: 'No se encuentra el personaje seleccionado.',
  REVISION_CONFLICT: 'Otra sesión ha modificado la ficha.',
  STORAGE_ERROR: 'No se pudo acceder al almacenamiento local.',
}

const labels = {
  new: 'Primera partida', loading: 'Cargando…', pending: 'Cambios pendientes', saving: 'Guardando…',
  saved: 'Guardado', error: 'Error de almacenamiento',
  conflict: 'Conflicto de sesión', empty: 'Sin personaje seleccionado',
}

type AppPage =
  | 'play'
  | 'character'
  | 'equipment'
  | 'abilities'

function App() {
  const [session] = useState(() => createSession(
    accept => loadSession(accept ? () => ({ ...structuredClone(wololo), id: crypto.randomUUID() }) : undefined),
    saveSession,
  ))
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  function close() {
    setOpen(false)
    trigger.current?.focus()
  }
  const choose = session.selector(selectSession)
  const generation = useRef(0)
  const [kept, setKept] = useState(false)
  const { character, status, code } = useSyncExternalStore(session.subscribe, session.snapshot)
  const dispatch = session.forCurrentCharacter()
  useEffect(() => {
    const lifecycle = generation
    const mount = ++lifecycle.current
    void session.start()
    const show = () => { void session.resume() }
    window.addEventListener('pageshow', show)
    const hide = () => { void session.flush() }
    const visibility = () => { if (document.hidden) hide(); else show() }
    const warn = (event: BeforeUnloadEvent) => {
      if (session.hasChanges()) {
        hide()
        event.preventDefault()
        event.returnValue = true
      }
    }
    document.addEventListener('visibilitychange', visibility)
    window.addEventListener('pagehide', hide)
    window.addEventListener('beforeunload', warn)
    return () => {
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('beforeunload', warn)
      window.removeEventListener('pageshow', show)
      hide()
      queueMicrotask(() => { if (lifecycle.current === mount) session.dispose() })
    }
  }, [session])

  const [currentPage, setCurrentPage] =
    useState<AppPage>('play')

  const retry = code === 'STORAGE_ERROR' && <button type="button" onClick={session.retry}>Reintentar</button>
  if (!character) return (
    <main className="app session-panel" role="status">
      <h1>{labels[status]}</h1>
      {code && errors[code]} {retry}
      {(status === 'empty' || code === 'INVALID_STATE') &&
        <Selector choose={choose} refresh={() => void session.recover()} />}
      {status === 'new' && <button onClick={() => session.accept()}>Comenzar con una copia de Wololo</button>}
    </main>
  )
  const blocked = status === 'loading' || status === 'error' || status === 'conflict'
  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          Uroboros
        </h1>

        <p className="character-name">
          <button ref={trigger} className="selector-trigger" aria-haspopup="dialog"
            disabled={blocked} onClick={() => setOpen(true)}>
            {character.identity.name || 'Sin nombre'} ▾
          </button>
          <small className="save-status" role="status">{labels[status]}</small>
        </p>
      </header>

      {open && !blocked && <Selector active={character.id} choose={choose}
        close={close} />}
      {blocked && <div role="alert" className="session-panel">
        {status === 'loading' ? 'Recuperando la selección…' : code && errors[code]} Edición pausada. {retry}
        {status === 'conflict' && <>
          <button onClick={() => setKept(true)}>Mantener cambios locales en pantalla</button>
          {kept && <span>Vista local conservada sin sobrescribir la ficha.</span>}
          <button onClick={() => {
            if (!session.hasChanges() || window.confirm('¿Descartar los cambios locales y recargar la ficha almacenada?')) {
              setKept(false)
              setOpen(false)
              void session.recover(true)
            }
          }}>Recargar la versión almacenada</button>
        </>}
      </div>}
      <div className="app-body">
        <aside className="sidebar">
          <nav
            className="navigation"
            aria-label="Navegación principal"
          >
            <button
              className={
                currentPage === 'play'
                  ? 'navigation-button active'
                  : 'navigation-button'
              }
              type="button"
              onClick={() => setCurrentPage('play')}
            >
              Jugar
            </button>

            <button
              className={
                currentPage === 'character'
                  ? 'navigation-button active'
                  : 'navigation-button'
              }
              type="button"
              onClick={() =>
                setCurrentPage('character')
              }
            >
              Ficha
            </button>

            <button
              className={
                currentPage === 'equipment'
                  ? 'navigation-button active'
                  : 'navigation-button'
              }
              type="button"
              onClick={() =>
                setCurrentPage('equipment')
              }
            >
              Equipo
            </button>

            <button
              className={
                currentPage === 'abilities'
                  ? 'navigation-button active'
                  : 'navigation-button'
              }
              type="button"
              onClick={() =>
                setCurrentPage('abilities')
              }
            >
              Más
            </button>
          </nav>
        </aside>

        <main key={character.id} className="main-content" inert={blocked}>
          {currentPage === 'play' && (
            <PlayPage
              character={character}
              dispatch={dispatch}
            />
          )}

          {currentPage === 'character' && (
            <CharacterPage character={character} />
          )}

          {currentPage === 'equipment' && (
            <EquipmentPage
              character={character}
              dispatch={dispatch}
            />
          )}

          {currentPage === 'abilities' && (
            <AbilitiesPage character={character} />
          )}
        </main>
      </div>
    </div>
  )
}

export default App
