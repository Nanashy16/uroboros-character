import assert from 'node:assert/strict'
import test from 'node:test'
import { validateCharacterRecord } from '../src/application/persistence/validation/validate-record.ts'
import { wololo } from '../src/fixtures/wololo.ts'

const time = '2024-02-29T12:30:45.000Z'
const record = {
  schemaVersion: 1, character: wololo, createdAt: time,
  updatedAt: time, revision: 1, deletedAt: null,
}

for (const deletedAt of [null, time, '2024-02-29T12:30:45Z']) {
  test('V1 conserva Wololo y deletedAt ' + deletedAt, () => {
    const data = { ...record, deletedAt }
    const before = structuredClone(data)
    assert.deepEqual(validateCharacterRecord(data), { valid: true, value: before })
    assert.deepEqual(data, before)
  })
}

for (const key of Object.keys(record)) {
  test('V1 requiere ' + key, () => {
    const data = { ...record }
    delete data[key]
    assert.equal(validateCharacterRecord(data).errors[0].code, 'MISSING_PROPERTY')
  })
}

for (const [key, values, code] of [
  ['schemaVersion', [0, 2, '1'], 'UNSUPPORTED_SCHEMA_VERSION'],
  ['revision', [0, -1, 1.5, 2 ** 53, Infinity, '1'], 'INVALID_REVISION'],
  ['createdAt', ['2025-02-29T12:30:45Z', 'ayer', null], 'INVALID_TIMESTAMP'],
  ['updatedAt', ['2024-02-29T12:30:45', '2024-02-29T24:00:00Z'], 'INVALID_TIMESTAMP'],
  ['deletedAt', [false, ''], 'INVALID_TIMESTAMP'],
  ['id', ['otro'], 'UNKNOWN_PROPERTY'],
]) {
  for (const value of values) {
    test('V1 rechaza ' + key + ' = ' + JSON.stringify(value) + ' (' + typeof value + ')', () => {
      const result = validateCharacterRecord({ ...record, [key]: value })
      assert.equal(result.valid, false)
      assert.equal(result.errors[0].path, key)
      assert.equal(result.errors[0].code, code)
    })
  }
}

test('V1 informa errores del personaje con ruta completa', () => {
  const character = { ...wololo, money: NaN }
  const result = validateCharacterRecord({ ...record, character })
  assert.equal(result.errors[0].path, 'character.money')
  assert.equal(result.errors[0].code, 'NON_FINITE_NUMBER')
})
