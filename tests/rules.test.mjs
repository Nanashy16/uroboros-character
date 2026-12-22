import assert from 'node:assert/strict'
import test from 'node:test'
import { talentsCatalog } from '../src/domain/uroboros/catalog/talents.ts'
import { createCharacter } from '../src/domain/uroboros/character.ts'
import { testCharacter } from '../src/domain/uroboros/character.test-data.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'
import { wololo } from '../src/fixtures/wololo.ts'

test('Wololo conserva las cinco estadísticas de referencia', () => {
  const { maxHealth, maxMana, initiative, baseDodge, dodge } = calculateCharacterStats(wololo)
  assert.deepEqual([maxHealth, maxMana, initiative, baseDodge, dodge], [35, 13, 8, 13, 16])
})

test('atributos independientes y esquiva con Inteligencia 6', () => {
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
    baseDodge: 16, dodge: 16,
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

for (const [intelligence, penalty, expected] of [
  [0, 0, 13],
  [1, 0, 13],
  [2, 0, 14],
  [3, 0, 14],
  [4, 0, 15],
  [5, 2, 13],
]) {
  test(`N-01 · Destreza 3, Inteligencia ${intelligence}, penalización ${penalty}`, () => {
    const character = createCharacter(testCharacter)
    character.attributes.dexterity.value = 3
    character.attributes.intelligence.value = intelligence
    character.ruleModifiers = {
      penalty, dodgeEquipmentBonus: 3, dodgeTemporaryBonus: 1, dodgeReduction: 2,
    }
    const stats = calculateCharacterStats(character)
    assert.equal(stats.baseDodge, expected)
    assert.equal(stats.dodge, expected + 2)
  })
}

test('N-02 · Devoción exige Sabiduría 2 y Fe 4', () => {
  const devotion = talentsCatalog.find(talent => talent.id === 'devocion-a-deidad')
  assert.equal(devotion.requirements, 'Sabiduría 2, Fe 4')
})
