import assert from 'node:assert/strict'
import test from 'node:test'
import { characterReducer as reduce } from '../src/features/character/character-reducer.ts'
import { createCharacter } from '../src/domain/uroboros/character.ts'
import { testCharacter } from '../src/domain/uroboros/character.test-data.ts'
import { wololo } from '../src/fixtures/wololo.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'

const add = {
  type: 'ADD_INVENTORY_ITEM', id: 'a', name: ' Cuerda ',
  category: 'Objetos Varios', quantity: 3,
}
const change = (type, amount, id = 'a') => ({ type, amount, id })
const equip = 'CHANGE_EQUIPPED_QUANTITY'
const total = 'CHANGE_ITEM_QUANTITY'
const wear = 'CHANGE_ARMOR_DURABILITY'

for (const source of [wololo, testCharacter]) {
  test(source.id + ' · recursos, límites y actualizaciones consecutivas', () => {
    for (const [type, key, maximum] of [
      ['SET_HEALTH', 'health', 'maxHealth'],
      ['SET_MANA', 'mana', 'maxMana'],
    ]) {
      const modified = createCharacter(source)
      modified.ruleModifiers = {
        ...modified.ruleModifiers,
        maxHealthBonus: 3, maxHealthMultiplier: 2,
        maxManaBonus: 3, maxManaMultiplier: 2,
      }
      const before = structuredClone(modified)
      const stats = calculateCharacterStats(modified)

      function update(state, value) {
        const snapshot = structuredClone(state)
        const result = reduce(state, { type, value })
        assert.deepEqual(state, snapshot)
        assert.deepEqual(result.ruleModifiers, before.ruleModifiers)
        return result
      }

      const full = update(modified, 9999)
      assert.equal(full.resources[key].current, stats[maximum])
      const empty = update(full, -1)
      assert.equal(empty.resources[key].current, 0)
      const increment = current => current + 1
      const next = update(update(empty, increment), increment)
      const expected = createCharacter(before)
      expected.resources[key].current = 2
      assert.deepEqual(next, expected)
      assert.equal(update(next, NaN), next)
      assert.deepEqual(modified, before)
    }
  })
}

test('inventario vacío, identificadores, cantidades y equipamiento', () => {
  const initial = createCharacter(testCharacter)
  const first = reduce(initial, add)
  assert.equal(first.inventory[0].name, 'Cuerda')
  assert.equal(first.inventory[0].equippedQuantity, 0)
  assert.equal(reduce(first, add), first)
  const second = reduce(first, { ...add, id: 'b' })
  assert.deepEqual(second.inventory.map(i => i.id), ['a', 'b'])
  const more = reduce(second, change(total, 2))
  assert.equal(reduce(more, change(equip, 10)), more)
  const equipped = reduce(more, change(equip, 5))
  assert.equal(equipped.inventory[0].equippedQuantity, 5)
  assert.equal(reduce(equipped, change(total, -3)), equipped)
  const less = reduce(reduce(equipped, change(equip, -3)), change(total, -3))
  assert.equal(less.inventory[0].equippedQuantity, 2)
  assert.equal(reduce(less, change(equip, -5)), less)
  const off = reduce(less, change(equip, -2))
  assert.equal(off.inventory[0].equippedQuantity, 0)
  assert.equal(reduce(off, change(total, -2)), off)
  assert.deepEqual(reduce(off, {type:'INVENTORY', base:off, move:{kind:'Retirar',id:'a',amount:2}, confirmed:true}).inventory, [second.inventory[1]])
  assert.equal(equipped.inventory[0].quantity, 5)
  assert.equal(first.inventory[0].quantity, 3)
  assert.deepEqual(initial, testCharacter)
  assert.equal(off.id, initial.id)
})

test('entradas inválidas e identificadores desconocidos', () => {
  for (const state of [testCharacter, wololo]) {
    for (const type of [total, equip, wear]) {
      assert.equal(reduce(state, change(type, 1, 'missing')), state)
    }
    for (const quantity of [0, -1, 0.5, Infinity, NaN]) {
      assert.equal(reduce(state, { ...add, quantity }), state)
    }
    assert.equal(reduce(state, { ...add, name: ' ' }), state)
  }
  const state = reduce(testCharacter, add)
  for (const type of [total, equip]) {
    assert.equal(reduce(state, change(type, 0.5)), state)
  }
})

test('durabilidad sin máximo, aislamiento y conservación de Wololo', () => {
  const original = structuredClone(wololo)
  const a = createCharacter(wololo)
  const b = createCharacter(wololo)
  const id = a.equipment.armor[0].id
  const damaged = reduce(a, change(wear, -999, id))
  const repaired = reduce(damaged, change(wear, 999, id))
  assert.equal(damaged.equipment.armor[0].durability, 0)
  assert.equal(reduce(a, change(wear, Infinity, id)), a)
  const expected = structuredClone(original)
  expected.equipment.armor[0].durability = 999
  assert.deepEqual(repaired, expected)
  const added = reduce(repaired, add)
  assert.equal(reduce(added, change(total, -4)), added)
  assert.deepEqual(reduce(added,{type:'INVENTORY',base:added,move:{kind:'Eliminar',id:'a'},confirmed:true}),expected)
  for (const state of [a, b, wololo]) assert.deepEqual(state, original)
})
