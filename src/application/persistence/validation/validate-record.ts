import { type CharacterRecord } from '../character-record.ts'
import { check, object, validate } from './validation-helpers.ts'
import { characterSchema, characterV2Schema } from './validate-character.ts'

// La comparación de ida y vuelta detecta fechas normalizadas como el 30 de febrero.
function isUtc(value: unknown): boolean {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(value)) return false
  const time = Date.parse(value)
  const canonical = value.replace(/(?:\.(\d+))?Z$/, (_, ms = '') => '.' + ms.padEnd(3, '0') + 'Z')
  return Number.isFinite(time) && new Date(time).toISOString() === canonical
}

const timestamp = check<string>(isUtc, 'INVALID_TIMESTAMP', 'Se esperaba una fecha ISO 8601 UTC.')
const record = (version: 1 | 2) => object<CharacterRecord>({
  schemaVersion: check<1 | 2>(v => v === version,
    'UNSUPPORTED_SCHEMA_VERSION', 'Versión de esquema no admitida.'),
  character: version === 1 ? characterSchema : characterV2Schema,
  createdAt: timestamp,
  updatedAt: timestamp,
  revision: check<number>(v => typeof v === 'number' && Number.isSafeInteger(v) && v > 0,
    'INVALID_REVISION', 'Se esperaba una revisión entera segura y positiva.'),
  deletedAt: check<string | null>(v => v === null || isUtc(v),
    'INVALID_TIMESTAMP', 'Se esperaba una fecha ISO 8601 UTC o null.'),
})

export function validateCharacterRecord(input: unknown) {
  const version = input && Object.getOwnPropertyDescriptor(input,'schemaVersion')?.value
  return validate(input, record(version === 2 ? 2 : 1))
}
