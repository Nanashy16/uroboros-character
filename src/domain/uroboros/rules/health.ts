import type { Character } from '../character'

export interface HealthModifiers {
  bonus?: number
  reduction?: number
  multiplier?: number
}

export function calculateBaseMaxHealth(
  character: Character,
): number {
  const { attributes } = character

  return (
    20 +
    attributes.vitality.value * 3 +
    attributes.strength.value * 2 +
    attributes.wisdom.value * 2 +
    attributes.dexterity.value +
    attributes.intelligence.value
  )
}

export function calculateMaxHealth(
  character: Character,
  modifiers: HealthModifiers = {},
): number {
  const {
    bonus = 0,
    reduction = 0,
    multiplier = 1,
  } = modifiers

  const baseHealth = calculateBaseMaxHealth(character)

  return Math.max(
    0,
    (baseHealth + bonus - reduction) * multiplier,
  )
}
