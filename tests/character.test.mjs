import assert from 'node:assert/strict'
import { createCharacter } from '../src/domain/uroboros/character.ts'
import { wololo } from '../src/fixtures/wololo.ts'
import { testCharacter } from '../src/domain/uroboros/character.test-data.ts'

const a = createCharacter(wololo)
const b = createCharacter(wololo)
assert.deepEqual(a, wololo)
assert.deepEqual(b, wololo)
assert.deepEqual(createCharacter(testCharacter), testCharacter)

const seen = new Set()
function visit(value) {
  if (!value || typeof value !== 'object') return
  assert.ok(!seen.has(value), 'Referencia compartida')
  seen.add(value)
  Object.values(value).forEach(visit)
}
visit(wololo)
visit(a)
visit(b)
a.inventory.pop()
a.attributes.strength.skills.pop()
a.resources.health.current++
assert.deepEqual(b, wololo)
assert.notDeepEqual(a, b)
