import type { Character } from '../character'
import {
  calculateBaseMaxHealth,
  calculateMaxHealth,
} from './health.ts'
import {
  calculateBaseMaxMana,
  calculateMaxMana,
} from './mana.ts'
import {
  calculateBaseInitiative,
  calculateInitiative,
} from './initiative.ts'
import {
  calculateBaseDodge,
  calculateDodge,
} from './dodge.ts'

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
  } = character.ruleModifiers ?? {}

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