import assert from 'node:assert/strict'
import test from 'node:test'
import { validateCharacter } from '../src/application/persistence/validation/validate-character.ts'
import { createCharacter } from '../src/domain/uroboros/character.ts'
import { testCharacter } from '../src/domain/uroboros/character.test-data.ts'
import { wololo } from '../src/fixtures/wololo.ts'

for (const [name, data] of [['Wololo', wololo], ['testCharacter', testCharacter], ['copia', createCharacter(wololo)]]) {
  test('Compatible con ' + name, () => {
    const before = structuredClone(data)
    assert.deepEqual(validateCharacter(data), { valid: true, value: before })
    assert.deepEqual(data, before)
  })
}

test('Los opcionales pueden omitirse', () => {
  const c = createCharacter(wololo)
  delete c.ruleModifiers
  delete c.identity.biography
  delete c.equipment.mainHand
  delete c.equipment.secondaryHand
  assert.equal(validateCharacter(c).valid, true)
})

test('Conserva textos, opcionales, orden y cantidades sin aplicar normativa', () => {
  const c = createCharacter(wololo)
  c.identity.biography = '  Texto sin recortar  '
  c.resources.health.current = c.resources.health.maximum + 100
  c.inventory[0].equippedQuantity = c.inventory[0].quantity + 2
  c.money = -0.5
  c.talents.push({ id: 'nuevo', name: 'Talento', requirements: 'Sin verificar' })
  const before = structuredClone(c)
  assert.deepEqual(validateCharacter(c), { valid: true, value: before })
})

function reject(input, path, code) {
  const result = validateCharacter(input)
  assert.equal(result.valid, false)
  assert.ok(result.errors.some(e => e.path === path && e.code === code && e.message), JSON.stringify(result.errors))
}

for (const input of [null, 3, [], 'texto']) {
  test('Rechaza raíz ' + JSON.stringify(input), () => reject(input, '', 'INVALID_TYPE'))
}

for (const [path, code, change] of [
  ['id', 'MISSING_PROPERTY', c => delete c.id],
  ['id', 'INVALID_IDENTIFIER', c => { c.id = '   ' }],
  ['identity.name', 'MISSING_PROPERTY', c => delete c.identity.name],
  ['resources.mana.maximum', 'MISSING_PROPERTY', c => delete c.resources.mana.maximum],
  ['inventory', 'INVALID_TYPE', c => { c.inventory = {} }],
  ['inventory[0].quantity', 'INVALID_TYPE', c => { c.inventory[0].quantity = '2' }],
  ['ruleModifiers.penalty', 'INVALID_TYPE', c => { c.ruleModifiers.penalty = false }],
  ['identity.biography', 'INVALID_TYPE', c => { c.identity.biography = undefined }],
  ['attributes.wisdom.skills[0].value', 'NON_FINITE_NUMBER', c => {
    c.attributes.wisdom.skills = [{ id: 'x', name: 'x', value: NaN }]
  }],
  ['equipment.armor[0].durability', 'NON_FINITE_NUMBER', c => {
    c.equipment.armor = [{ id: 'a', name: 'a', tier: 0, durability: Infinity }]
  }],
  ['combat.magicalProtection.darkness', 'INVALID_TYPE', c => { c.combat.magicalProtection.darkness = null }],
  ['progression.totalXp', 'INVALID_TYPE', c => { c.progression.totalXp = '25' }],
  ['talents[0].source', 'INVALID_TYPE', c => { c.talents = [{ id: 'x', name: 'x', source: 4 }] }],
  ['identity.extra', 'UNKNOWN_PROPERTY', c => { c.identity.extra = true }],
  ['revision', 'UNKNOWN_PROPERTY', c => { c.revision = 1 }],
  ['inventory', 'INVALID_STRUCTURE', c => { delete c.inventory[0] }],
  ['identity', 'INVALID_STRUCTURE', c => { c.identity = new Date() }],
  ['resources.health.current', 'INVALID_TYPE', c => { c.resources.health.current = c }],
]) {
  test(code + ' en ' + path, () => {
    const c = createCharacter(wololo)
    change(c)
    reject(c, path, code)
  })
}

for (const value of [NaN, Infinity, -Infinity]) {
  test('Rechaza ' + value, () => reject({ ...wololo, money: value }, 'money', 'NON_FINITE_NUMBER'))
}
