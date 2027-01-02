import { talentsCatalog } from '../../domain/uroboros/catalog/talents.ts'
import { masteryCatalog } from '../../domain/uroboros/catalog/masteries.ts'
import { korPsalms } from '../../domain/uroboros/kor-psalms.ts'
import { validateCharacterRecord } from '../persistence/validation/validate-record.ts'
import { fail, limits, type Exchange } from './format.ts'

type Notice = {
  path: string
  count: number
  category: 'warning' | 'normative'
  code: 'MANUAL_ABILITY' | 'REVIEW_COUNTER'
}

const catalogs = {
  talents: new Set<string>(talentsCatalog.map(item => item.id)),
  miracles: new Set(korPsalms.flatMap(p => [p.id, ...p.miracles.map(m => m.id)])),
  masteries: new Set<string>(masteryCatalog.map(item => item.id)),
}

function checkRecord(input: unknown, index: number, ids: Set<string>, notices: Notice[]) {
  const base = 'records[' + index + '].'
  const result = validateCharacterRecord(input)
  if (!result.valid) {
    const { code, path } = result.errors[0]
    if (code === 'UNSUPPORTED_SCHEMA_VERSION') fail(10, base + path)
    if (code === 'INVALID_IDENTIFIER') fail(12, base + path)
    if (code === 'INVALID_REVISION' || code === 'INVALID_TIMESTAMP') fail(14, base + path)
    fail(11, base + path)
  }
  if (result.value.deletedAt !== null) fail(9, base + 'deletedAt')
  const c = result.value.character
  const root = base + 'character.'
  if (ids.has(c.id)) fail(12, root + 'id')
  ids.add(c.id)

  function unique(items: { id: string }[], field: string) {
    const seen = new Set<string>()
    let manual = 0
    items.forEach(({ id }, i) => {
      const path = root + field + '[' + i + '].id'
      // Alias histórico de T05. Solo se usa como clave de comparación.
      const key = field === 'talents' && id === 'devocion-deidad' ? 'devocion-a-deidad' : id
      if (!id.trim() || seen.has(key)) fail(13, path)
      seen.add(key)
      if (field === 'talents' || field === 'miracles' || field === 'masteries') {
        if (!catalogs[field].has(key)) manual++
      }
    })
    if (manual) notices.push({ path: root + field, count: manual, category: 'warning', code: 'MANUAL_ABILITY' })
  }
  unique(c.racialTraits, 'racialTraits')
  for (const [name, attr] of Object.entries(c.attributes)) unique(attr.skills, 'attributes.' + name + '.skills')
  for (const field of ['talents', 'miracles', 'masteries'] as const) unique(c[field], field)
  if (!('assignments' in c.equipment)) {
    unique(c.equipment.armor, 'equipment.armor')
    c.equipment.armor.forEach(({ durability }, i) => {
      if (durability < 0) fail(14, root + 'equipment.armor[' + i + '].durability')
    })
    const { mainHand, secondaryHand } = c.equipment
    if (mainHand && !mainHand.id.trim()) fail(13, root + 'equipment.mainHand.id')
    if (secondaryHand && (!secondaryHand.id.trim() || secondaryHand.id === mainHand?.id)) {
      fail(13, root + 'equipment.secondaryHand.id')
    }
  }
  unique(c.inventory, 'inventory')
  c.inventory.forEach(({ quantity, equippedQuantity = 0 }, i) => {
    const path = root + 'inventory[' + i + '].'
    if (!Number.isSafeInteger(quantity) || quantity < 0) fail(14, path + 'quantity')
    if (!Number.isSafeInteger(equippedQuantity) || equippedQuantity < 0 || equippedQuantity > quantity) {
      fail(14, path + 'equippedQuantity')
    }
  })
  for (const key of ['ethicsXp', 'mentalityXp', 'styleXp'] as const) {
    if (c.progression[key] !== 0) {
      notices.push({ path: root + 'progression.' + key, category: 'normative', count: 1, code: 'REVIEW_COUNTER' })
    }
  }
}

export function validateDocument(input: unknown) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail(11)
  const doc = input as Exchange
  const fields = ['format', 'kind', 'formatVersion', 'exportedAt', 'app', 'records']
  for (const key of fields) if (!Object.hasOwn(doc, key)) fail(11, key)
  if (doc.format !== 'uroboros' || doc.app !== 'uroboros-character' ||
      (doc.kind !== 'character' && doc.kind !== 'collection')) fail(9)
  if (doc.formatVersion !== 1 && doc.formatVersion !== 2) fail(10, 'formatVersion')
  for (const key of Object.keys(doc)) if (!fields.includes(key) && key !== 'appVersion') fail(11, key)
  if (Object.hasOwn(doc, 'appVersion') && typeof doc.appVersion !== 'string') fail(11, 'appVersion')
  const date = doc.exportedAt
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString() !== date.replace(/(?:\.(\d+))?Z$/, (_, ms = '') => '.' + ms.padEnd(3, '0') + 'Z')) {
    fail(14, 'exportedAt')
  }
  if (!Array.isArray(doc.records) || !doc.records.length ||
      (doc.kind === 'character' && doc.records.length !== 1)) fail(11, 'records')
  if (doc.records.length > limits.records) fail(15, 'records')
  const hasV2 = doc.records.some(r => r?.schemaVersion === 2)
  if (hasV2 !== (doc.formatVersion === 2)) fail(10, 'formatVersion')
  const notices: Notice[] = []
  const ids = new Set<string>()
  doc.records.forEach((record, i) => checkRecord(record, i, ids, notices))
  return { document: doc, notices }
}
