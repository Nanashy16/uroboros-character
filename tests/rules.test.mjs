import assert from 'node:assert/strict'
import test from 'node:test'
import { createCharacter } from '../src/domain/uroboros/character.ts'
import { testCharacter } from '../src/domain/uroboros/character.test-data.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { wololo } from '../src/fixtures/wololo.ts'

test('Wololo conserva las cinco estadísticas de referencia', () => {
  const { maxHealth, maxMana, initiative, baseDodge, dodge } = calculateCharacterStats(wololo)
  assert.deepEqual([maxHealth, maxMana, initiative, baseDodge, dodge], [35, 13, 8, 13, 16])
})

test('atributos independientes y esquiva según V1.1', () => {
  const character = createCharacter(testCharacter)
  const a = character.attributes
  a.strength.value = 1
  a.vitality.value = 2
  a.dexterity.value = 3
  a.energy.value = 4
  a.wisdom.value = 5
  a.intelligence.value = 6
  assert.deepEqual(calculateCharacterStats(character), {
    baseMaxHealth: 47, maxHealth: 47,
    baseMaxMana: 39, maxMana: 39,
    penalty: 0, baseInitiative: 12, initiative: 12,
    baseDodge: 13, dodge: 13,
  })
})

test('modificadores, límites compartidos e inmutabilidad', () => {
  const character = createCharacter(testCharacter)
  character.attributes.dexterity.value = 3
  character.ruleModifiers = {
    maxHealthBonus: 4, maxHealthReduction: 2, maxHealthMultiplier: 2,
    maxManaBonus: 5, maxManaReduction: 1, maxManaMultiplier: 3,
    penalty: 2, initiativeBonus: 3, initiativeReduction: 1,
    dodgeEquipmentBonus: 1, dodgeTemporaryBonus: 3, dodgeReduction: 2,
  }
  const before = structuredClone(character)
  const stats = calculateCharacterStats(character)
  assert.deepEqual([stats.maxHealth, stats.maxMana, stats.initiative, stats.dodge], [50, 42, 6, 13])
  const full = characterReducer(character, { type: 'SET_HEALTH', value: 999 })
  const next = characterReducer(full, { type: 'SET_MANA', value: x => x + 999 })
  assert.equal(next.resources.health.current, stats.maxHealth)
  assert.equal(next.resources.mana.current, stats.maxMana)
  assert.deepEqual(character, before)
})
