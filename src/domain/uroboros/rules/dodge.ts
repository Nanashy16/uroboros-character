import type { Character } from '../character'

export interface DodgeModifiers {
  penalty?: number
  equipmentBonus?: number
  temporaryBonus?: number
  reduction?: number
}

export function calculateBaseDodge(
  character: Character,
  penalty = 0,
): number {
  return Math.floor(
    10 +
    character.attributes.dexterity.value +
    character.attributes.intelligence.value / 2 -
    penalty
  )
}

export function calculateDodge(
  character: Character,
  modifiers: DodgeModifiers = {},
): number {
  const {
    penalty = 0,
    equipmentBonus = 0,
    temporaryBonus = 0,
    reduction = 0,
  } = modifiers

  const baseDodge = calculateBaseDodge(
    character,
    penalty,
  )

  return Math.max(
    0,
    baseDodge +
      equipmentBonus +
      temporaryBonus -
      reduction,
  )
}