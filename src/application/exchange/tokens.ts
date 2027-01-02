import { fail, limits, materialize } from './format.ts'

// Compara significando y exponente decimales sin expandir potencias.
// Así 1.20e1 equivale a 12, pero 1.0000000000000001 no equivale a 1.
function decimal(token: string) {
  const [mantissa, exponent = '0'] = token.toLowerCase().split('e')
  const [whole, fraction = ''] = mantissa.replace('-', '').split('.')
  const digits = (whole + fraction).replace(/^0+/, '')
  if (!digits) return '0'
  let end = digits.length
  while (digits[end - 1] === '0') end--
  return digits.slice(0, end) + 'e' + (Number(exponent) - fraction.length + digits.length - end)
}

export function unicode(value: string) {
  if (/[\uD800-\uDFFF]/u.test(value)) fail(6)
}

export function safeKey(key: string) {
  if (key === '__proto__' || key === 'prototype' || key === 'constructor') fail(8)
}

export function scan(text: string, recovery = false) {
  let pos = 0
  let nodes = 0
  let kind: string | undefined
  const space = /[ \n\r\t]*/y
  const primitive = /true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y

  function skip() {
    space.lastIndex = pos
    space.test(text)
    pos = space.lastIndex
  }
  function take(char: string) {
    if (text[pos] !== char) return false
    pos++
    return true
  }
  function string(): string {
    const start = pos
    if (!take('"')) fail(7)
    while (pos < text.length) {
      if (take('"')) {
        const value: string = materialize(recovery, () => JSON.parse(text.slice(start, pos)), 7)
        unicode(value)
        return value
      }
      if (text[pos] === '\\') pos++
      pos++
    }
    fail(7)
  }
  const path: string[] = []
  function value(depth: number, field?: string, item?: string) {
    if (++nodes > limits.nodes) fail(15)
    skip()
    if (item === 'slots' || item === 'origins') {
      if (text[pos] !== '"') fail(11, path.join(''))
      string()
      return
    }
    if (item && text[pos] !== '{') fail(11, path.join(''))
    if (text[pos] === '"') {
      const token = string()
      if (depth === 2 && field === 'kind') kind = token
      return
    }
    const object = take('{')
    if (object || take('[')) {
      if (depth > limits.depth) fail(15)
      const close = object ? '}' : ']'
      const keys = new Set<string>()
      let count = 0
      skip()
      if (take(close)) {
        if (item) fail(11, path.join('') + '.id')
        return
      }
      do {
        skip()
        let key: string | undefined
        if (object) {
          key = string()
          safeKey(key)
          if (keys.has(key)) fail(8)
          keys.add(key)
          // Ningún objeto V1 tiene más de 16 campos.
          if (keys.size > 32) fail(11)
          skip()
          if (!take(':')) fail(7)
        } else if (depth === 2 && field === 'records' && count >= limits.records) {
          fail(15, 'records')
        }
        if (!object && ((field === 'slots' && count >= 2) || (field === 'origins' && count >= 4)))
          fail(11, path.join(''))
        // Las listas de V1 contienen objetos con ID y nombre.
        // Evita materializar millones de errores por elementos vacíos.
        path.push(object ? (depth === 1 ? '' : '.') + key : '[' + count++ + ']')
        value(depth + 1, key, !object && field !== 'records' ? field : undefined)
        path.pop()
        skip()
      } while (take(','))
      if (!take(close)) fail(7)
      if (item === 'assignments') {
        if (!keys.has('itemId') || !keys.has('slots')) fail(11, path.join(''))
        return
      }
      if (item && !keys.has('id')) fail(11, path.join('') + '.id')
      if (item && !keys.has('name')) fail(11, path.join('') + '.name')
      return
    }
    primitive.lastIndex = pos
    const token = primitive.exec(text)?.[0]
    if (!token) fail(7)
    pos = primitive.lastIndex
    if (token === 'true' || token === 'null' || token === 'false') return
    const number = Number(token)
    if (!Number.isFinite(number) || decimal(token) !== decimal(String(number))) fail(14)
  }

  skip()
  if (pos === text.length) fail(4)
  value(1)
  skip()
  if (pos !== text.length) fail(7)
  return { kind, nodes }
}
