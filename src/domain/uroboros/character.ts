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

export interface CharacterRuleModifiers {
  penalty?: number

  maxHealthBonus?: number
  maxHealthReduction?: number
  maxHealthMultiplier?: number

  maxManaBonus?: number
  maxManaReduction?: number
  maxManaMultiplier?: number

  initiativeBonus?: number
  initiativeReduction?: number

  dodgeEquipmentBonus?: number
  dodgeTemporaryBonus?: number
  dodgeReduction?: number
}

export interface Character {
  ruleModifiers?: CharacterRuleModifiers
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
