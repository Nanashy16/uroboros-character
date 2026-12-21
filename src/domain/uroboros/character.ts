import type { CharacterAttributes } from './attributes'
import type { CharacterResources } from './resources'
import type { CharacterProgression } from './progression'
import type { CombatState } from './combat'
import type {
  CharacterEquipment,
  InventoryItem,
} from './equipment'
import type {
  CharacterTalent,
  CharacterMiracle,
  CharacterMastery,
} from './abilities'

export interface CharacterIdentity {
  name: string
  race: string
  ethics: string
  mentality: string
  style: string
  biography?: string
}

export interface CharacterTrait {
  id: string
  name: string
  description: string
}

export interface Character {
  id: string

  identity: CharacterIdentity
  racialTraits: CharacterTrait[]

  progression: CharacterProgression

  attributes: CharacterAttributes
  resources: CharacterResources
  combat: CombatState

  equipment: CharacterEquipment
  inventory: InventoryItem[]

  talents: CharacterTalent[]
  miracles: CharacterMiracle[]
  masteries: CharacterMastery[]

  money: number
}

export function createCharacter(data: Character): Character {
  return structuredClone(data)
}
