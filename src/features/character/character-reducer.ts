import { values } from './defenses.ts'
import { prepareInventory } from './inventory.ts'
import { preparePurchase } from './purchase.ts'
import { prepareExperience, prepareGrant } from './experience.ts'
import { prepareAttributes } from './attributes.ts'
import { prepareIdentity } from './identity.ts'
import type { Character } from '../../domain/uroboros/character'
import { calculateCharacterStats } from '../../domain/uroboros/rules/character-stats.ts'
import type { CharacterAction } from './character-actions'

export function characterReducer(state: Character, action: CharacterAction): Character {
  const { resources, equipment } = state

  switch (action.type) {
    case 'BUY_POINT':
      return action.base === state ? preparePurchase(state, action.target, action.accepted).candidate : state

    case 'GRANT_XP':
      return action.base === state ? prepareGrant(state, action.destination).candidate : state

    case 'EDIT_EXPERIENCE':
      return action.base === state ? prepareExperience(state, action.draft).candidate : state

    case 'EDIT_ATTRIBUTES':
      return action.base === state ? prepareAttributes(state, action.draft, action.accepted).candidate : state

    case 'EDIT_IDENTITY':
      return action.base === state ? prepareIdentity(state, action.draft).candidate : state

    case 'SET_HEALTH':
    case 'SET_MANA': {
      const key = action.type === 'SET_HEALTH' ? 'health' : 'mana'
      const resource = resources[key]
      const value = typeof action.value === 'function'
        ? action.value(resource.current)
        : action.value
      const stats = calculateCharacterStats(state)
      const maximum = key === 'health' ? stats.maxHealth : stats.maxMana
      if (!Number.isFinite(value) || !Number.isFinite(maximum)) return state

      const current = Math.max(0, Math.min(maximum, value))
      if (current === resource.current) return state
      return {
        ...state,
        resources: { ...resources, [key]: { ...resource, current } },
      }
    }

    case 'INVENTORY':
      return action.base === state ? prepareInventory(state, action.move, action.confirmed).candidate : state

    case 'ADD_INVENTORY_ITEM':
      return prepareInventory(state, { ...action, kind: 'Añadir', name: action.name.trim() }).candidate

    case 'CHANGE_ITEM_QUANTITY':
    case 'CHANGE_EQUIPPED_QUANTITY': {
      if (!Number.isSafeInteger(action.amount)) return state
      const positive = action.amount > 0
      const kind = action.type === 'CHANGE_ITEM_QUANTITY'
        ? positive ? 'Incrementar' : 'Retirar'
        : positive ? 'Equipar' : 'Liberar'
      return prepareInventory(state, { kind, id: action.id, amount: Math.abs(action.amount) }).candidate
    }

    case 'CHANGE_ARMOR_DURABILITY': {
      if ('assignments' in equipment) {
        if (!Number.isFinite(action.amount) || !equipment.assignments.some(a => a.itemId === action.id)) return state
        const row = state.inventory.find(i => i.id === action.id)
        if (!row || !('defense' in row) || !row.defense) return state
        const durability = Math.max(0, row.defense.durability + action.amount)
        if (!Number.isFinite(durability) || durability === row.defense.durability) return state
        const max = values(row)[1]
        if (max!=='' && durability>Number(max)) return state
        const next = { ...row, defense: { ...row.defense, durability } }
        return { ...state, inventory: state.inventory.map(i => i === row ? next : i) }
      }
      const index = equipment.armor.findIndex(piece => piece.id === action.id)
      if (index < 0 || !Number.isFinite(action.amount)) return state
      const piece = equipment.armor[index]
      const durability = Math.max(0, piece.durability + action.amount)
      if (!Number.isFinite(durability)) return state
      const armor = equipment.armor.slice()
      armor[index] = { ...piece, durability }
      return { ...state, equipment: { ...equipment, armor } }
    }
  }
}
