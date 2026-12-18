import { useState } from 'react'

import '../styles/App.css'

import PlayPage from '../pages/PlayPage'
import CharacterPage from '../pages/CharacterPage'
import AbilitiesPage from '../pages/AbilitiesPage'
import EquipmentPage from '../pages/EquipmentPage'

import { wololo } from '../fixtures/wololo'

import type {
  InventoryItem,
  Armor,
} from '../domain/uroboros/equipment'

type AppPage =
  | 'play'
  | 'character'
  | 'equipment'
  | 'abilities'

function App() {
  const [currentPage, setCurrentPage] =
    useState<AppPage>('play')

  const [currentHealth, setCurrentHealth] =
    useState(wololo.resources.health.current)

  const [currentMana, setCurrentMana] =
    useState(wololo.resources.mana.current)

  const [inventory, setInventory] =
    useState<InventoryItem[]>(() =>
      wololo.inventory.map((item) => ({ ...item })),
    )

  const [armor, setArmor] =
    useState<Armor[]>(() =>
      wololo.equipment.armor.map((piece) => ({
        ...piece,
      })),
    )

  return (
    <div className="app">
      <header className="app-header">
        <h1 className="app-title">
          Uroboros
        </h1>

        <p className="character-name">
          {wololo.identity.name}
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
              currentHealth={currentHealth}
              currentMana={currentMana}
              onHealthChange={setCurrentHealth}
              onManaChange={setCurrentMana}
            />
          )}

          {currentPage === 'character' && (
            <CharacterPage />
          )}

          {currentPage === 'equipment' && (
            <EquipmentPage
              inventory={inventory}
              onInventoryChange={setInventory}
              armor={armor}
              onArmorChange={setArmor}
            />
          )}

          {currentPage === 'abilities' && (
            <AbilitiesPage />
          )}
        </main>
      </div>
    </div>
  )
}

export default App