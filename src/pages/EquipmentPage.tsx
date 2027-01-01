import type { Dispatch } from 'react'
import type { CharacterAction } from '../features/character/character-actions'
import Inventory from './Inventory'
import type { InventoryCommit } from '../features/character/inventory'

import type { Character } from '../domain/uroboros/character'

interface EquipmentPageProps {
  ready: boolean
  editor: () => InventoryCommit
  character: Character
  dispatch: Dispatch<CharacterAction>
}

function EquipmentPage({
  character,
  dispatch, ready, editor,
}: EquipmentPageProps) {
  const { equipment: { armor } } = character
  function changeDurability(id: string, amount: number) {
    dispatch({ type: 'CHANGE_ARMOR_DURABILITY', id, amount })
  }

  return (
    <>
      <section className="character-header">
        <div>
          <span className="eyebrow">
            Gestión de equipo
          </span>

          <h2>Equipo e inventario</h2>

          <p className="character-description">
            Gestiona los objetos de {character.identity.name}
          </p>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Armas registradas</h2>
        </div>

        <div className="equipment-grid">
          <article className="equipment-card">
            <h3>Arma principal</h3>

            {character.equipment.mainHand ? (
              <>
                <strong>
                  {character.equipment.mainHand.name}
                  {' '}T{character.equipment.mainHand.tier}
                </strong>

                <p>
                  Impacto: {character.equipment.mainHand.impact}
                </p>

                <p>
                  Daño: {character.equipment.mainHand.damage}
                </p>
              </>
            ) : (
              <p>Sin arma asignada</p>
            )}
          </article>

          <article className="equipment-card">
            <h3>Arma secundaria</h3>

            {character.equipment.secondaryHand ? (
              <>
                <strong>
                  {character.equipment.secondaryHand.name}
                  {' '}T{character.equipment.secondaryHand.tier}
                </strong>

                <p>
                  Impacto: {character.equipment.secondaryHand.impact}
                </p>

                <p>
                  Daño: {character.equipment.secondaryHand.damage}
                </p>
              </>
            ) : (
              <p>Sin arma asignada</p>
            )}
          </article>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Durabilidad de armaduras</h2>
        </div>

        <div className="equipment-grid">
          {armor.map((piece) => (
            <article
              className="equipment-card"
              key={piece.id}
            >
              <h3>
                {piece.name} T{piece.tier}
              </h3>

              <p className="durability-value">
                Durabilidad: {piece.durability}
              </p>

              <div className="equipment-controls">
                <button
                  type="button"
                  onClick={() =>
                    changeDurability(piece.id, -5)
                  }
                >
                  -5
                </button>

                <button
                  type="button"
                  onClick={() =>
                    changeDurability(piece.id, -1)
                  }
                >
                  -1
                </button>

                <button
                  type="button"
                  onClick={() =>
                    changeDurability(piece.id, 1)
                  }
                >
                  +1
                </button>

                <button
                  type="button"
                  onClick={() =>
                    changeDurability(piece.id, 5)
                  }
                >
                  +5
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <Inventory character={character} ready={ready} editor={editor} />
    </>
  )
}

export default EquipmentPage
