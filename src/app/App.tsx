import { useReducer, useState } from 'react'

import '../styles/App.css'

import PlayPage from '../pages/PlayPage'
import CharacterPage from '../pages/CharacterPage'
import AbilitiesPage from '../pages/AbilitiesPage'
import EquipmentPage from '../pages/EquipmentPage'

import { createCharacter } from '../domain/uroboros/character'
import { wololoRuleModifiers } from '../fixtures/wololo-modifiers'
import { wololo } from '../fixtures/wololo'

import { characterReducer } from '../features/character/character-reducer'

type AppPage =
  | 'play'
  | 'character'
  | 'equipment'
  | 'abilities'

function App() {
  const [character, dispatch] = useReducer(characterReducer, wololo, createCharacter)

  const [currentPage, setCurrentPage] =
    useState<AppPage>('play')

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          Uroboros
        </h1>

        <p className="character-name">
          {character.identity.name}
        </p>
      </header>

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

        <main className="main-content">
          {currentPage === 'play' && (
            <PlayPage
              character={character}
              modifiers={wololoRuleModifiers}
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