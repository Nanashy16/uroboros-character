import { preparePurchase } from './purchase.ts'
import { prepareExperience, prepareGrant } from './experience.ts'
import { prepareAttributes } from './attributes.ts'
import { prepareIdentity } from './identity.ts'
import type { Character } from '../../domain/uroboros/character'
import { calculateCharacterStats } from '../../domain/uroboros/rules/character-stats.ts'
import type { CharacterAction } from './character-actions'

export function characterReducer(state: Character, action: CharacterAction): Character {
  const { resources, inventory, equipment } = state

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

    case 'ADD_INVENTORY_ITEM': {
      const { id, category, quantity } = action
      const name = action.name.trim()
      if (
        !id.trim() || !name || !category.trim() ||
        !Number.isSafeInteger(quantity) || quantity < 1 ||
        inventory.some(item => item.id === id)
      ) return state

      const item = { id, name, category, quantity, equippedQuantity: 0 }
      return { ...state, inventory: [...inventory, item] }
    }

    case 'CHANGE_ITEM_QUANTITY':
    case 'CHANGE_EQUIPPED_QUANTITY': {
      const index = inventory.findIndex(item => item.id === action.id)
      if (index < 0 || !Number.isSafeInteger(action.amount)) return state
      const item = inventory[index]
      const changingTotal = action.type === 'CHANGE_ITEM_QUANTITY'
      const quantity = changingTotal ? item.quantity + action.amount : item.quantity
      if (!Number.isSafeInteger(quantity)) return state
      if (quantity <= 0) {
        return { ...state, inventory: inventory.filter((_, i) => i !== index) }
      }

      const requested = item.equippedQuantity + (changingTotal ? 0 : action.amount)
      const equippedQuantity = Math.max(0, Math.min(quantity, requested))
      const next = inventory.slice()
      next[index] = { ...item, quantity, equippedQuantity }
      return { ...state, inventory: next }
    }

    case 'CHANGE_ARMOR_DURABILITY': {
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
