import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { ExchangeError, limits } from '../src/application/exchange/format.ts'
import { scan } from '../src/application/exchange/tokens.ts'
import { calculateCharacterStats } from '../src/domain/uroboros/rules/character-stats.ts'
import { characterReducer } from '../src/features/character/character-reducer.ts'

const fixture = name => readFileSync(new URL('./fixtures/exchange/' + name + '.json', import.meta.url))
const example = (name = 'character') => JSON.parse(fixture(name))
const raw = doc => Buffer.from(JSON.stringify(doc))
const read = input => deserialize(typeof input === 'string' ? Buffer.from(input) : input)
const character = doc => doc.records[0].character
function roundTrip(doc) {
  const oracle = structuredClone(doc)
  const result = deserialize(serialize(doc))
  assert.deepEqual(result.document, oracle)
  assert.deepEqual(doc, oracle)
  return result
}
function reject(operation, id, path) {
  assert.throws(operation, error => {
    assert.ok(error instanceof ExchangeError)
    assert.equal(error.code, 'ER07-' + String(id).padStart(2, '0'))
    if (path) assert.equal(error.path, path)
    return true
  })
}

for (const name of ['character', 'collection', 'full']) {
  test('004–006 009 010 023–027 029 031 | ' + name, () => {
    const expected = example(name)
    const { document } = deserialize(fixture(name))
    assert.deepEqual(document, expected)
    assert.equal(document.records.length, name === 'collection' ? 2 : 1)
    assert.equal(character(document).identity.biography, 'Línea 1\nÁrbol 🦉')
    const result = roundTrip(document)
    if (name === 'collection') {
      assert.equal(Object.hasOwn(result.document.records[1].character.identity, 'biography'), false)
      assert.deepEqual(document.records.map(r => r.character.inventory[0].id), ['i1', 'i1'])
    }
    if (name === 'full') {
      assert.deepEqual(calculateCharacterStats(character(result.document)), calculateCharacterStats(character(expected)))
      assert.equal(result.notices.filter(n => n.code === 'MANUAL_ABILITY').length, 3)
      assert.equal(result.notices.filter(n => n.category === 'normative').length, 3)
    }
  })
}

test('021 | agotamiento real y recursos consumidos', () => {
  const doc = example()
  const base = character(doc)
  assert.equal(characterReducer(base, { type: 'CHANGE_ITEM_QUANTITY', id: 'i1', amount: -2 }), base)
  doc.records[0].character = characterReducer(base, {
    type: 'INVENTORY', base, confirmed: true, move: { kind: 'Retirar', id: 'i1', amount: 2 },
  })
  assert.deepEqual(character(doc).inventory, [])
  character(doc).resources.health.current = 0
  character(doc).resources.mana.current = 99
  roundTrip(doc)
})

for (const [label, change, error, path] of [
  ['007 individual doble', d => d.kind = 'character', 11],
  ['008 última ficha', d => delete d.records[1].character.money, 11, 'records[1].character.money'],
  ['014 extra', d => character(d).identity.extra = 'privado', 11, 'records[0].character.identity.extra'],
  ['015 antigua', d => d.formatVersion = 0, 10],
  ['016 futura', d => d.formatVersion = 3, 10],
  ['V2 sin registros nuevos', d => d.formatVersion = 2, 10],
  ['017 esquema', d => d.records[0].schemaVersion = 2, 10],
  ['018 fecha', d => d.exportedAt = '2026-02-30T00:00:00Z', 14],
  ['019 revisión', d => d.records[0].revision = 1.5, 14],
  ['020 equipado', d => character(d).inventory[0].equippedQuantity = 3, 14],
  ['022 manos', d => {
    const weapon = character(example('full')).equipment.mainHand
    Object.assign(character(d).equipment, { mainHand: weapon, secondaryHand: weapon })
  }, 13],
  ['028 papelera', d => d.records[0].deletedAt = d.exportedAt, 9],
  ['vacía', d => d.records = [], 11],
  ['sin fecha', d => delete d.exportedAt, 11],
  ['sin UTC', d => d.records[0].createdAt = '2026-01-01', 14],
  ['revisión cero', d => d.records[0].revision = 0, 14],
  ['revisión insegura', d => d.records[0].revision = 2 ** 53, 14],
  ['ID repetido', d => d.records[1].character.id = character(d).id, 12],
  ['ID vacío', d => character(d).id = ' ', 12],
  ['ID interno', d => character(d).inventory[0].id = '', 13],
  ['cantidad', d => character(d).inventory[0].quantity = 0.5, 14],
  ['negativa', d => character(d).inventory[0].equippedQuantity = -1, 14],
  ['tipo', d => character(d).money = '1', 11],
  ['lista', d => character(d).talents = {}, 11],
  ['extra sobre', d => d.settings = {}, 11],
  ['app', d => d.app = 'otra', 9],
  ['formato', d => d.format = 'otro', 9],
  ['appVersion', d => d.appVersion = 1, 11],
  ['alias', d => character(d).talents = ['devocion-deidad','devocion-a-deidad'].map(id => ({ id, name:'a' })), 13],
]) {
  test(label, () => {
    const doc = example('collection')
    change(doc)
    const before = structuredClone(doc)
    reject(() => deserialize(raw(doc)), error, path)
    reject(() => serialize(doc), error, path)
    assert.deepEqual(doc, before)
  })
}

const original = fixture('character').toString()
const replace = (key, value) => original.replace('"' + key + '": ', '"' + key + '": ' + value)
const scenarios = [
  ['', 'Archivo vacío', 'Elegir otro'],
  [new Uint8Array(limits.collection + 1), 'Archivo demasiado grande', 'Usar copia individual'],
  [Buffer.from([0xc3, 0x28]), 'Codificación no compatible', 'Solicitar original'],
  ['{"records":[', 'JSON dañado', 'Recuperar copia previa'],
  [replace('id', '"a","i\\u0064":'), 'Documento ambiguo', 'Elegir original'],
  [original.replace('"character"', '"integral"'), 'Tipo de copia no admitido', 'Elegir ficha o colección'],
  [original.replace('"formatVersion": 1', '"formatVersion": 9'), 'Versión incompatible', 'Conservar original'],
  ['{"format":"uroboros"}', 'Faltan datos o hay campos incompatibles', 'Mostrar ruta sin valor'],
  [original.replace('demo-01', ' '), 'Identidad inválida', 'Solicitar copia correcta'],
  [original.replace('"i1"', '""'), 'Objetos incompatibles', 'Revisar origen'],
  [original.replace('"revision": 4','"revision": 0'), 'Datos incoherentes', 'Usar otra versión'],
  ['['.repeat(13) + ']'.repeat(13), 'Estructura excesiva', 'Cancelar lectura'],
]
scenarios.forEach(([input, message, action], i) => {
  test((81 + i) + ' | ' + message, () => {
    const before = typeof input === 'string' ? input : Uint8Array.from(input)
    assert.throws(() => read(input), { message, action, code: 'ER07-' + String(i + 4).padStart(2, '0') })
    if (typeof input !== 'string') assert.deepEqual(new Uint8Array(input), before)
  })
})

test('012 013 | duplicadas, prototipos y escapes', () => {
  for (const key of ['__proto__', 'prototype', 'constructor', 'id', 'i\\u0064']) {
    reject(() => read(replace('id', '"a","' + key + '":')), 8)
  }
  assert.equal({}.polluted, undefined)
})

test('011 | precisión decimal, exponentes y cero con signo', () => {
  const amount = text => read(original.replace('"money": 0', '"money": ' + text))
  for (const text of ['1e309', '1e-500', '9007199254740993', '0.10000000000000001']) reject(() => amount(text), 14)
  assert.equal(character(amount('1.2500e-1').document).money, 0.125)
  for (const money of [-0, 0.1, -0.5, Number.MIN_VALUE, Number.MAX_VALUE]) {
    const doc = example()
    character(doc).money = money
    roundTrip(doc)
  }
})

test('UTF-8, BOM único, sintaxis y texto literal', () => {
  const doc = read('\ufeff' + original).document
  doc.appVersion = 'futura'
  character(doc).identity.name = '  e\u0301 " \\ 🐍 <img>\n '
  roundTrip(doc)
  for (const text of ['\ufeff\ufeff' + original, original + 'x', '[1,]', '{"a":01}', '"\\x"']) reject(() => read(text), 7)
  reject(() => read('"\\ud800"'), 6)
  reject(() => read('"\\udc00"'), 6)
})

test('escritor sin coerción, ejecución ni omisiones', () => {
  let calls = 0
  for (const mutate of [
    d => d.toJSON = () => calls++,
    d => Object.defineProperty(d, 'app', { get() { calls++ } }),
    d => d.records.length++,
    d => d[Symbol()] = 1,
    d => d.appVersion = undefined,
    d => Object.setPrototypeOf(d.records, { toJSON() { calls++ } }),
    d => d.extra = 1n,
  ]) {
    const doc = example()
    mutate(doc)
    reject(() => serialize(doc), 11)
  }
  assert.equal(calls, 0)
  for (const [value, code] of [[Infinity, 14], [NaN, 14], ['\ud800', 6]]) {
    const doc = example()
    character(doc).money = value
    reject(() => serialize(doc), code)
  }
})

test('030 | profundidad y nodos antes de materializar', () => {
  for (const n of [11, 12, 13]) {
    const text = '['.repeat(n) + ']'.repeat(n)
    if (n > 12) reject(() => scan(text), 15)
    else assert.equal(scan(text).nodes, n)
    reject(() => serialize(JSON.parse(text)), n > 12 ? 15 : 11)
  }
  for (const n of [limits.nodes - 1, limits.nodes, limits.nodes + 1]) {
    const text = '[' + '0,'.repeat(n - 2) + '0]'
    if (n > limits.nodes) reject(() => scan(text), 15)
    else assert.equal(scan(text).nodes, n)
  }
})

for (const kind of ['character', 'collection']) {
  test('030 | bytes ' + kind, () => {
    const doc = example(kind)
    const identity = character(doc).identity
    identity.biography = '🦉'
    identity.biography += 'x'.repeat(limits[kind] - raw(doc).length - 1)
    for (const diff of [-1, 0, 1]) {
      const bytes = raw(doc)
      assert.equal(bytes.length, limits[kind] + diff)
      if (diff > 0) {
        reject(() => serialize(doc), 5)
        reject(() => deserialize(bytes), 5)
      } else {
        assert.equal(serialize(doc).length, bytes.length)
        assert.deepEqual(deserialize(bytes).document, doc)
      }
      identity.biography += 'x'
    }
  })
}

test('030 | registros y listas internas sin corte arbitrario', () => {
  const doc = example('collection')
  doc.records = Array.from({ length: 999 }, (_, i) => {
    const row = structuredClone(doc.records[0])
    row.character.id = String(i)
    return row
  })
  roundTrip(doc)
  doc.records.push(example().records[0])
  roundTrip(doc)
  doc.records.push(example().records[0])
  reject(() => serialize(doc), 15)
  reject(() => deserialize(raw(doc)), 15)
  for (const diff of [-1, 0, 1]) {
    const single = example()
    character(single).identity.biography = 'x'.repeat(262144 + diff)
    character(single).inventory = Array.from({ length: 10000 + diff }, (_, i) => ({
      ...character(single).inventory[0], id: String(i),
    }))
    roundTrip(single)
  }
})

test('listas incompatibles y avisos agrupados por ámbito', () => {
  const doc = example('full')
  character(doc).talents.push({ id: 'manual:y', name: 'Y' })
  assert.equal(roundTrip(doc).notices.find(n => n.path.endsWith('.talents')).count, 2)
  for (const item of [null, {}, 0, ['x'], { name: 'X' }]) {
    character(doc).inventory = [item]
    reject(() => deserialize(raw(doc)), 11)
  }
})

test('ruta de elemento incompleto sin contenido del personaje', () => {
  const doc = example()
  delete character(doc).inventory[0].name
  reject(() => deserialize(raw(doc)), 11, 'records[0].character.inventory[0].name')
})

function armorPieces(...values) {
  return values.map((durability, i) => ({ id: 'armor-' + i, name: 'Pieza', tier: 1, durability }))
}

for (const [kind, index, durability] of [
  ['character', 0, -1],
  ['character', 0, -0.25],
  ['collection', 0, -1],
  ['collection', 1, -0.25],
]) {
  for (const operation of ['serialize', 'deserialize']) {
    test(`INC-T07A-01 · ${operation} ${kind} registro ${index} durabilidad ${durability}`, () => {
      const doc = example(kind)
      doc.records[index].character.equipment.armor = armorPieces(0, durability, 1.5)
      const before = structuredClone(doc)
      const bytes = raw(doc)
      const snapshot = Buffer.from(bytes)
      let result
      assert.throws(() => {
        result = operation === 'serialize' ? serialize(doc) : deserialize(bytes)
      }, {
        name: 'ExchangeError', code: 'ER07-14', category: 'functional',
        path: `records[${index}].character.equipment.armor[1].durability`,
      })
      assert.equal(result, undefined)
      assert.deepEqual(doc, before)
      assert.deepEqual(bytes, snapshot)
    })
  }
}

test('INC-T07A-01 · conserva cero, enteros y decimales positivos sin máximo añadido', () => {
  const doc = example('collection')
  character(doc).equipment.armor = armorPieces(0, 1, 0.125, Number.MAX_VALUE)
  assert.deepEqual(deserialize(raw(doc)).document, doc)
  roundTrip(doc)
})

test('OBS-T07A-01 · conserva la fila 0/0 hasta su eliminación confirmada', () => {
  const doc = example()
  const c = character(doc)
  c.inventory[0].quantity = 0
  assert.equal(c.inventory[0].equippedQuantity, 0)
  const copy = character(roundTrip(doc).document)
  assert.deepEqual(copy.inventory, c.inventory)
  assert.equal(characterReducer(copy, { type: 'CHANGE_ITEM_QUANTITY', id: 'i1', amount: -1 }), copy)
  const next = characterReducer(copy, {
    type: 'INVENTORY', base: copy, confirmed: true, move: { kind: 'Eliminar', id: 'i1' },
  })
  assert.deepEqual(next.inventory, [])
  assert.deepEqual(copy.inventory, c.inventory)
  doc.records[0].character = next
  roundTrip(doc)
})
