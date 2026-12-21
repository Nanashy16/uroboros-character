import type { Dispatch } from 'react'
import type { CharacterAction } from '../features/character/character-actions'
import { useState } from 'react'

import type { Character } from '../domain/uroboros/character'

interface EquipmentPageProps {
  character: Character
  dispatch: Dispatch<CharacterAction>
}

function EquipmentPage({
  character,
  dispatch,
}: EquipmentPageProps) {
  const { inventory, equipment: { armor } } = character
  const [newItemName, setNewItemName] = useState('')
  const [newItemCategory, setNewItemCategory] =
    useState('Objetos Varios')
  const [newItemQuantity, setNewItemQuantity] = useState(1)

  function changeQuantity(id: string, amount: number) {
    dispatch({ type: 'CHANGE_ITEM_QUANTITY', id, amount })
  }

  function changeEquippedQuantity(id: string, amount: number) {
    dispatch({ type: 'CHANGE_EQUIPPED_QUANTITY', id, amount })
  }

  function changeDurability(id: string, amount: number) {
    dispatch({ type: 'CHANGE_ARMOR_DURABILITY', id, amount })
  }

  function addItem() {
    const name = newItemName.trim()

    if (!name || !Number.isSafeInteger(newItemQuantity) || newItemQuantity < 1) {
      return
    }

    dispatch({
      type: 'ADD_INVENTORY_ITEM',
      id: crypto.randomUUID(),
      name,
      category: newItemCategory,
      quantity: newItemQuantity,
    })

    setNewItemName('')
    setNewItemQuantity(1)
  }

  const categories = [
    'Armas',
    'Armaduras',
    'Objetos Varios',
  ]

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

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Inventario</h2>
        </div>

        {categories.map((category) => {
          const items = inventory.filter(
            (item) => item.category === category,
          )

          return (
            <div
              className="inventory-category"
              key={category}
            >
              <h3>{category}</h3>

              {items.length === 0 ? (
                <p>No hay objetos en esta categoría.</p>
              ) : (
                <div className="inventory-list">
                  {items.map((item) => (
                    <article
                      className="inventory-item"
                      key={item.id}
                    >
                      <div className="inventory-item-info">
                        <strong>
                          {item.name}
                          {item.tier !== undefined
                            ? ` T${item.tier}`
                            : ''}
                        </strong>

                        <span>
                          Cantidad: {item.quantity}
                        </span>

                        <span>
                          Equipados: {item.equippedQuantity}
                        </span>
                      </div>

                      <div className="inventory-actions">
                        <div className="inventory-action-group">
                          <span>Cantidad</span>

                          <button
                            type="button"
                            aria-label={`Reducir cantidad de ${item.name}`}
                            onClick={() =>
                              changeQuantity(item.id, -1)
                            }
                          >
                            -1
                          </button>

                          <button
                            type="button"
                            aria-label={`Aumentar cantidad de ${item.name}`}
                            onClick={() =>
                              changeQuantity(item.id, 1)
                            }
                          >
                            +1
                          </button>
                        </div>

                        <div className="inventory-action-group">
                          <span>Equipados</span>

                          <button
                            type="button"
                            aria-label={`Desequipar ${item.name}`}
                            onClick={() =>
                              changeEquippedQuantity(
                                item.id,
                                -1,
                              )
                            }
                          >
                            -1
                          </button>

                          <button
                            type="button"
                            aria-label={`Equipar ${item.name}`}
                            onClick={() =>
                              changeEquippedQuantity(
                                item.id,
                                1,
                              )
                            }
                          >
                            +1
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Añadir objeto</h2>
        </div>

        <div className="equipment-card">
          <div className="inventory-form">
            <label>
              Nombre del objeto

              <input
                type="text"
                value={newItemName}
                onChange={(event) =>
                  setNewItemName(event.target.value)
                }
                placeholder="Ej. Poción de salud"
              />
            </label>

            <label>
              Categoría

              <select
                value={newItemCategory}
                onChange={(event) =>
                  setNewItemCategory(event.target.value)
                }
              >
                {categories.map((category) => (
                  <option
                    key={category}
                    value={category}
                  >
                    {category}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Cantidad

              <input
                type="number"
                min="1"
                step="1"
                value={newItemQuantity}
                onChange={(event) => {
                  const value = Number(event.target.value)

                  setNewItemQuantity(
                    Number.isFinite(value)
                      ? Math.max(1, Math.floor(value))
                      : 1,
                  )
                }}
              />
            </label>

            <button
              className="add-item-button"
              type="button"
              onClick={addItem}
              disabled={!newItemName.trim()}
            >
              Añadir al inventario
            </button>
          </div>
        </div>
      </section>
    </>
  )
}

export default EquipmentPage