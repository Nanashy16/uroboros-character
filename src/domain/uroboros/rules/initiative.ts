import type { Character } from '../character'

export interface InitiativeModifiers {
  penalty?: number
  bonus?: number
  reduction?: number
}

export function calculateBaseInitiative(
  character: Character,
  penalty = 0,
): number {
  const { attributes } = character

  return (
    attributes.dexterity.value * 2 +
    attributes.vitality.value +
    attributes.energy.value -
    penalty
  )
}

export function calculateInitiative(
  character: Character,
  modifiers: InitiativeModifiers = {},
): number {
  const {
    penalty = 0,
    bonus = 0,
    reduction = 0,
  } = modifiers

  const baseInitiative = calculateBaseInitiative(
    character,
    penalty,
  )

  return Math.max(
    0,
    baseInitiative + bonus - reduction,
  )
}