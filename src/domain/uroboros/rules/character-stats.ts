import type { Character } from '../character'
import {
  calculateBaseMaxHealth,
  calculateMaxHealth,
} from './health'
import {
  calculateBaseMaxMana,
  calculateMaxMana,
} from './mana'
import {
  calculateBaseInitiative,
  calculateInitiative,
} from './initiative'
import {
  calculateBaseDodge,
  calculateDodge,
} from './dodge'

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

export interface CalculatedCharacterStats {
  baseMaxHealth: number
  maxHealth: number

  baseMaxMana: number
  maxMana: number

  penalty: number

  baseInitiative: number
  initiative: number

  baseDodge: number
  dodge: number
}

export function calculateCharacterStats(
  character: Character,
  modifiers: CharacterRuleModifiers = {},
): CalculatedCharacterStats {
  const {
    penalty = 0,

    maxHealthBonus = 0,
    maxHealthReduction = 0,
    maxHealthMultiplier = 1,

    maxManaBonus = 0,
    maxManaReduction = 0,
    maxManaMultiplier = 1,

    initiativeBonus = 0,
    initiativeReduction = 0,

    dodgeEquipmentBonus = 0,
    dodgeTemporaryBonus = 0,
    dodgeReduction = 0,
  } = modifiers

  const baseMaxHealth =
    calculateBaseMaxHealth(character)

  const maxHealth = calculateMaxHealth(character, {
    bonus: maxHealthBonus,
    reduction: maxHealthReduction,
    multiplier: maxHealthMultiplier,
  })

  const baseMaxMana =
    calculateBaseMaxMana(character)

  const maxMana = calculateMaxMana(character, {
    bonus: maxManaBonus,
    reduction: maxManaReduction,
    multiplier: maxManaMultiplier,
  })

  const baseInitiative = calculateBaseInitiative(
    character,
    penalty,
  )

  const initiative = calculateInitiative(character, {
    penalty,
    bonus: initiativeBonus,
    reduction: initiativeReduction,
  })

  const baseDodge = calculateBaseDodge(
    character,
    penalty,
  )

  const dodge = calculateDodge(character, {
    penalty,
    equipmentBonus: dodgeEquipmentBonus,
    temporaryBonus: dodgeTemporaryBonus,
    reduction: dodgeReduction,
  })

  return {
    baseMaxHealth,
    maxHealth,

    baseMaxMana,
    maxMana,

    penalty,

    baseInitiative,
    initiative,

    baseDodge,
    dodge,
  }
}