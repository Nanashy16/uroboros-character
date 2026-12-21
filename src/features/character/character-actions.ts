import type { HealthModifiers } from '../../domain/uroboros/rules/health'
import type { ManaModifiers } from '../../domain/uroboros/rules/mana'

type ResourceUpdate = number | ((current: number) => number)

export type CharacterAction =
  | { type: 'SET_HEALTH'; value: ResourceUpdate; modifiers?: HealthModifiers }
  | { type: 'SET_MANA'; value: ResourceUpdate; modifiers?: ManaModifiers }
  | {
      type: 'ADD_INVENTORY_ITEM'
      id: string
      name: string
      category: string
      quantity: number
    }
  | { type: 'CHANGE_ITEM_QUANTITY'; id: string; amount: number }
  | { type: 'CHANGE_EQUIPPED_QUANTITY'; id: string; amount: number }
  | { type: 'CHANGE_ARMOR_DURABILITY'; id: string; amount: number }
