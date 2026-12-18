import type { Character } from '../character'
import type { CharacterRuleModifiers } from './character-stats'
import { calculateCharacterStats } from './character-stats'

export interface RuleValidationResult {
  name: string
  expected: number
  actual: number
  valid: boolean
}

export function validateCharacterRules(
  character: Character,
  modifiers: CharacterRuleModifiers,
): RuleValidationResult[] {
  const stats = calculateCharacterStats(
    character,
    modifiers,
  )

  return [
    {
      name: 'PV máximos',
      expected: 35,
      actual: stats.maxHealth,
      valid: stats.maxHealth === 35,
    },
    {
      name: 'PM máximos',
      expected: 13,
      actual: stats.maxMana,
      valid: stats.maxMana === 13,
    },
    {
      name: 'Iniciativa',
      expected: 8,
      actual: stats.initiative,
      valid: stats.initiative === 8,
    },
    {
      name: 'Esquiva base',
      expected: 13,
      actual: stats.baseDodge,
      valid: stats.baseDodge === 13,
    },
    {
      name: 'Esquiva con equipo',
      expected: 16,
      actual: stats.dodge,
      valid: stats.dodge === 16,
    },
  ]
}