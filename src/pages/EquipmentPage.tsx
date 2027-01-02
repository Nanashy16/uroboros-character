import { WeaponDetails } from '../components/WeaponCard'
import Conversion, { type BeginConversion } from './Conversion'
import { equipmentView, twoHands } from '../domain/uroboros/objects'
import type { Dispatch } from 'react'
import type { CharacterAction } from '../features/character/character-actions'
import Inventory from './Inventory'
import type { InventoryCommit } from '../features/character/inventory'

import type { Character } from '../domain/uroboros/character'

interface EquipmentPageProps {
  conversion: BeginConversion
  ready: boolean
  editor: () => InventoryCommit
  character: Character
  dispatch: Dispatch<CharacterAction>
}

function EquipmentPage({
  character,
  dispatch, ready, editor, conversion,
}: EquipmentPageProps) {
  const equipment = equipmentView(character)
  const { armor } = equipment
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

        {!('assignments' in character.equipment) && <p>Para crear, editar o mover armas individuales utiliza la conversión voluntaria a V2 al final de Equipo. Puedes seguir usando V1.</p>}
        <div className="equipment-grid">
          <article className="equipment-card">
            <h3>{twoHands(character) ? 'Ambas manos' : 'Mano principal'}</h3>

            {equipment.mainHand ? (
              <>
                <strong>
                  {equipment.mainHand.name}
                  {' '}T{equipment.mainHand.tier}
                </strong>

                <p>
                  Impacto: {equipment.mainHand.impact}
                </p>

                <p>
                  Daño: {equipment.mainHand.damage}
                </p>
                <WeaponDetails character={character} id={equipment.mainHand.id}/>
              </>
            ) : (
              <p>Libre · Sin arma asignada</p>
            )}
          </article>

          <article className="equipment-card">
            <h3>Mano secundaria</h3>

            {twoHands(character) ? <p>Ocupada por el arma principal a dos manos.</p> : equipment.secondaryHand ? (
              <>
                <strong>
                  {equipment.secondaryHand.name}
                  {' '}T{equipment.secondaryHand.tier}
                </strong>

                <p>
                  Impacto: {equipment.secondaryHand.impact}
                </p>

                <p>
                  Daño: {equipment.secondaryHand.damage}
                </p>
                <WeaponDetails character={character} id={equipment.secondaryHand.id}/>
              </>
            ) : (
              <p>Libre · Sin arma asignada</p>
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
      {!('assignments' in character.equipment) && <Conversion base={character} ready={ready} begin={conversion}/>}
    </>
  )
}

export default EquipmentPage
