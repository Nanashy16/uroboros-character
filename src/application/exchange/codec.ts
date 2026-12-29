import { validateDocument } from './compatibility.ts'
import { fail, limits, type ExchangeV1 } from './format.ts'
import { safeKey, scan, unicode } from './tokens.ts'

export function deserialize(bytes: Uint8Array) {
  if (!(bytes instanceof Uint8Array)) fail(6)
  if (bytes.byteLength > limits.collection) fail(5)
  let text: string
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes) } catch { fail(6) }
  const { kind } = scan(text)
  if (kind === 'character' && bytes.byteLength > limits.character) fail(5)
  return validateDocument(JSON.parse(text))
}

// Recorrido de datos planos sin invocar getters, toJSON ni iteradores del documento.
// Contabiliza cada aparición de un objeto compartido, incluso en grafos cíclicos.
function encode(input: unknown) {
  const encoder = new TextEncoder()
  let budget: number = limits.collection
  let nodes = 0

  function quoted(text: string) {
    if (text.length > budget) fail(5)
    unicode(text)
    const token = JSON.stringify(text)
    budget -= encoder.encode(token).length
    return token
  }
  function visit(value: unknown, depth: number): string {
    if (++nodes > limits.nodes) fail(15)
    if (budget < 0) fail(5)
    if (typeof value === 'string') return quoted(value)
    if (value === null || typeof value === 'boolean' || typeof value === 'number') {
      if (typeof value === 'number' && !Number.isFinite(value)) fail(14)
      const token = Object.is(value, -0) ? '-0' : String(value)
      budget -= token.length
      return token
    }
    if (typeof value !== 'object') fail(11)
    if (depth > limits.depth) fail(15)
    const list = Array.isArray(value)
    const proto = Object.getPrototypeOf(value)
    if (list ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) fail(11)
    const keys = Reflect.ownKeys(value)
    if (list) {
      if (depth === 2 && value.length > limits.records) fail(15, 'records')
      if (keys.pop() !== 'length' || keys.length !== value.length) fail(11)
    } else if (keys.length > 32) fail(11)
    budget -= 2 + Math.max(0, keys.length - 1) + (list ? 0 : keys.length)
    const parts = keys.map((key, index) => {
      if (typeof key !== 'string' || (list && key !== String(index))) fail(11)
      safeKey(key)
      const field = Object.getOwnPropertyDescriptor(value, key)
      if (!field?.enumerable || !('value' in field)) fail(11)
      return (list ? '' : quoted(key) + ':') + visit(field.value, depth + 1)
    })
    return list ? '[' + parts.join(',') + ']' : '{' + parts.join(',') + '}'
  }

  const text = visit(input, 1)
  if (budget < 0) fail(5)
  return encoder.encode(text)
}

function equivalent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && equivalent(Reflect.get(a, key), Reflect.get(b, key)))
}

export function serialize(document: ExchangeV1): Uint8Array {
  const bytes = encode(document)
  const copy = deserialize(bytes)
  if (!equivalent(document, copy.document)) fail(11)
  return bytes
}
