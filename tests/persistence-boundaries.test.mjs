import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { wololo } from '../src/fixtures/wololo.ts'

const root = new URL('../src/application/persistence/', import.meta.url)
const hooks = registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context)
    assert.ok(resolved.url.startsWith(root.href), 'Dependencia externa en ejecución: ' + specifier)
    return resolved
  },
})
try {
  const { validateCharacter } = await import('../src/application/persistence/validation/validate-character.ts')
  const { validateCharacterRecord } = await import('../src/application/persistence/validation/validate-record.ts')

  test('Funciona en Node sin DOM, React, motor de reglas ni almacenamiento', () => {
    assert.equal(typeof window, 'undefined')
    assert.equal(validateCharacter(wololo).valid, true)
    assert.equal(validateCharacterRecord(null).valid, false)
  })

  test('No muta un personaje congelado recursivamente', () => {
    function freeze(data) {
      if (data && typeof data === 'object') {
        Object.values(data).forEach(freeze)
        Object.freeze(data)
      }
    }
    const input = structuredClone(wololo)
    freeze(input)
    assert.equal(validateCharacter(input).valid, true)
    assert.deepEqual(input, wololo)
  })

  test('Conserva datos inválidos y devuelve todos los errores independientes', () => {
    const input = { ...structuredClone(wololo), money: NaN, extra: true }
    delete input.identity.name
    const before = structuredClone(input)
    const result = validateCharacter(input)
    assert.deepEqual(result.errors.map(e => e.path).sort(), ['extra', 'identity.name', 'money'])
    assert.deepEqual(input, before)
  })

  test('No ejecuta getters durante la validación', () => {
    const input = Object.defineProperty({ ...wololo }, 'money', {
      get() { throw new Error('No leer') },
    })
    assert.equal(validateCharacter(input).errors[0].code, 'INVALID_STRUCTURE')
  })
} finally {
  hooks.deregister()
}
