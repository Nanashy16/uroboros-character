import { useEffect, useState, useSyncExternalStore } from 'react'

import '../styles/App.css'

import PlayPage from '../pages/PlayPage'
import CharacterPage from '../pages/CharacterPage'
import AbilitiesPage from '../pages/AbilitiesPage'
import EquipmentPage from '../pages/EquipmentPage'

import { createSession } from '../application/session'
import { wololo } from '../fixtures/wololo'

import { loadSession, saveSession } from '../infrastructure/local/character-repository'

const labels = {
  loading: 'Cargando…', pending: 'Cambios pendientes', saving: 'Guardando…',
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
    () => loadSession(() => ({ ...structuredClone(wololo), id: crypto.randomUUID() })),
    saveSession,
  ))
  const { character, status } = useSyncExternalStore(session.subscribe, session.snapshot)
  const { dispatch } = session
  useEffect(() => {
    void session.start()
    const hide = () => { void session.flush() }
    const visibility = () => { if (document.hidden) hide() }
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
      hide()
    }
  }, [session])

  const [currentPage, setCurrentPage] =
    useState<AppPage>('play')

  const retry = <button type="button" onClick={session.retry}>Reintentar</button>
  if (!character) return (
    <main className="app" role="status">
      {labels[status]} {status === 'error' && retry}
    </main>
  )
  const blocked = status === 'error' || status === 'conflict'
  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          Uroboros
        </h1>

        <p className="character-name">
          {character.identity.name}
          <small className="save-status" role="status">{labels[status]}</small>
        </p>
      </header>

      {blocked && <div role="alert">
        Edición pausada. Los cambios siguen en esta pestaña y se perderán al recargar.
        {status === 'error' ? retry : ' Otra sesión cambió la ficha o la selección. Anota tus cambios antes de recargar.'}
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

        <main className="main-content" inert={blocked}>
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
