import type { Character } from '../character'

export interface ManaModifiers {
  bonus?: number
  reduction?: number
  multiplier?: number
}

export function calculateBaseMaxMana(
  character: Character,
): number {
  const { attributes } = character

  return (
    10 +
    attributes.energy.value * 3 +
    attributes.intelligence.value * 2 +
    attributes.wisdom.value
  )
}

export function calculateMaxMana(
  character: Character,
  modifiers: ManaModifiers = {},
): number {
  const {
    bonus = 0,
    reduction = 0,
    multiplier = 1,
  } = modifiers

  const baseMana = calculateBaseMaxMana(character)

  return Math.max(
    0,
    (baseMana + bonus - reduction) * multiplier,
  )
}