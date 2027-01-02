import type { Character } from '../../domain/uroboros/character'
import type { IdentityDraft } from './identity'

type ResourceUpdate = number | ((current: number) => number)

export type CharacterAction =
  | { type: 'INVENTORY'; base: Character; move: import('./inventory').Movement; confirmed: boolean }
  | { type: 'BUY_POINT'; base: Character; target: import('./purchase').Purchase; accepted: boolean }
  | { type: 'GRANT_XP'; base: Character; destination: import('./experience').Grant }
  | { type: 'EDIT_EXPERIENCE'; base: Character; draft: import('./experience').ExperienceDraft }
  | { type: 'EDIT_ATTRIBUTES'; base: Character; draft: import('./attributes').AttributeDraft; accepted: boolean }
  | { type: 'EDIT_IDENTITY'; base: Character; draft: IdentityDraft }
  | { type: 'SET_HEALTH'; value: ResourceUpdate }
  | { type: 'SET_MANA'; value: ResourceUpdate }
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
