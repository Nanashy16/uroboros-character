import type { CharacterAttributes } from './attributes'
import type { CharacterResources } from './resources'
import type { CharacterProgression } from './progression'
import type { CombatState } from './combat'
import type {
  CharacterEquipment,
  InventoryItem, Lot, Instance, EquipmentV2,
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

  equipment: CharacterEquipment | EquipmentV2
  inventory: (InventoryItem | Lot | Instance)[]

  talents: CharacterTalent[]
  miracles: CharacterMiracle[]
  masteries: CharacterMastery[]

  money: number
}

export function createCharacter(data: Character): Character {
  return structuredClone(data)
}

export type CharacterV1 = Omit<Character,"equipment" | "inventory"> & { equipment: CharacterEquipment, inventory: InventoryItem[] }
export type CharacterV2 = Omit<Character,"equipment" | "inventory"> & { equipment: EquipmentV2, inventory: (Lot | Instance)[] }

export function isV2(c: Character): c is CharacterV2 {
  return 'assignments' in c.equipment
}
