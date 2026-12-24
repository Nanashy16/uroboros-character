import type { CharacterRepository } from '../../application/persistence/character-repository'
import { CHARACTER_SCHEMA_VERSION, type CharacterRecord } from '../../application/persistence/character-record.ts'
import type { RepositoryError } from '../../application/persistence/repository-errors'
import { validateCharacter } from '../../application/persistence/validation/validate-character.ts'
import { validateCharacterRecord } from '../../application/persistence/validation/validate-record.ts'
import { run, type Session } from './indexeddb.ts'

const both = ['characters', 'settings']
const selection = 'activeCharacterId'
const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim()
function invalid(path: string): RepositoryError {
  const code = path === 'expectedRevision' ? 'INVALID_REVISION'
    : path === 'scope' ? 'INVALID_TYPE' : 'INVALID_IDENTIFIER'
  return { code: 'INVALID_DATA', errors: [{ path, code, message: 'Valor inválido en ' + path }] }
}

function lookup<T>(s: Session<T>, id: string, next: (record: CharacterRecord | null) => void) {
  s.read(s.store('characters').get(id), value => {
    if (value === undefined) return next(null)
    const parsed = validateCharacterRecord(value)
    if (parsed.valid === false) return s.fail({ code: 'INVALID_DATA', errors: parsed.errors })
    next(parsed.value)
  })
}

function write(s: Session<CharacterRecord>, record: CharacterRecord, create = false) {
  const parsed = validateCharacterRecord(record)
  if (parsed.valid === false) return s.fail({ code: 'INVALID_DATA', errors: parsed.errors })
  const store = s.store('characters')
  if (create) {
    const request = store.add(record)
    request.onerror = () => {
      if (request.error?.name === 'ConstraintError')
        s.fail({ code: 'DUPLICATE_ID', id: record.character.id })
    }
  } else store.put(record)
  s.finish(record)
}

export function createIndexedDbCharacterRepository(name = 'uroboros-character'): CharacterRepository {
  function change<T>(id: string, expected: number, trash: boolean, stores: string[],
    apply: (s: Session<T>, record: CharacterRecord) => void): Promise<T> {
    if (!validId(id)) return Promise.reject(invalid('id'))
    if (!Number.isSafeInteger(expected) || expected < 1) return Promise.reject(invalid('expectedRevision'))
    return run<T>(name, stores, 'readwrite', s => lookup(s, id, record => {
      if (!record) return s.fail({ code: 'NOT_FOUND', id })
      if (record.revision !== expected)
        return s.fail({ code: 'REVISION_CONFLICT', id, expected, actual: record.revision })
      if ((record.deletedAt !== null) !== trash) return s.fail({ code: 'INVALID_STATE', id })
      apply(s, record)
    }))
  }

  return {
    async list(scope = 'active') {
      if (scope !== 'active' && scope !== 'trash') throw invalid('scope')
      return run<CharacterRecord[]>(name, ['characters'], 'readonly', s => {
        const records: CharacterRecord[] = []
        s.read(s.store('characters').openCursor(), cursor => {
          if (!cursor) return s.finish(records)
          const parsed = validateCharacterRecord(cursor.value)
          if (parsed.valid === false) return s.fail({ code: 'INVALID_DATA', errors: parsed.errors })
          if ((parsed.value.deletedAt === null) === (scope === 'active')) records.push(parsed.value)
          cursor.continue()
        })
      })
    },
    async getById(id) {
      if (!validId(id)) throw invalid('id')
      return run<CharacterRecord | null>(name, ['characters'], 'readonly', s => lookup(s, id, s.finish))
    },
    async save(input, expected) {
      const parsed = validateCharacter(input)
      if (parsed.valid === false) throw { code: 'INVALID_DATA', errors: parsed.errors } satisfies RepositoryError
      let character
      try { character = structuredClone(parsed.value) }
      catch (cause) { throw { code: 'STORAGE_ERROR', cause } satisfies RepositoryError }
      if (expected === null) return run<CharacterRecord>(name, ['characters'], 'readwrite', s => {
        const now = new Date().toISOString()
        write(s, { schemaVersion: CHARACTER_SCHEMA_VERSION, character, revision: 1,
          createdAt: now, updatedAt: now, deletedAt: null }, true)
      })
      return change<CharacterRecord>(character.id, expected, false, ['characters'], (s, old) =>
        write(s, { ...old, character, revision: expected + 1, updatedAt: new Date().toISOString() }))
    },
    getActiveCharacterId() {
      return run<string | null>(name, both, 'readonly', s => {
        s.read(s.store('settings').get(selection), id => {
          if (id === undefined) return s.finish(null)
          if (!validId(id)) return s.fail(invalid(selection))
          lookup(s, id, record => {
            if (!record || record.deletedAt !== null) return s.fail({ code: 'INVALID_STATE', id })
            s.finish(id)
          })
        })
      })
    },
    async setActiveCharacterId(id) {
      if (id !== null && !validId(id)) throw invalid('id')
      return run<void>(name, both, 'readwrite', s => {
        const settings = s.store('settings')
        if (id === null) { settings.delete(selection); return }
        lookup(s, id, record => {
          if (!record) return s.fail({ code: 'NOT_FOUND', id })
          if (record.deletedAt !== null) return s.fail({ code: 'INVALID_STATE', id })
          settings.put(id, selection)
        })
      })
    },
    moveToTrash(id, expected) {
      return change<CharacterRecord>(id, expected, false, both, (s, old) => {
        const settings = s.store('settings')
        s.read(settings.get(selection), active => {
          if (active !== undefined && !validId(active)) return s.fail(invalid(selection))
          if (active === id) settings.delete(selection)
          const now = new Date().toISOString()
          write(s, { ...old, updatedAt: now, deletedAt: now, revision: expected + 1 })
        })
      })
    },
    restore(id, expected) {
      return change<CharacterRecord>(id, expected, true, ['characters'], (s, old) =>
        write(s, { ...old, deletedAt: null, updatedAt: new Date().toISOString(), revision: expected + 1 }))
    },
    deletePermanently(id, expected) {
      return change<void>(id, expected, true, ['characters'], s => { s.store('characters').delete(id) })
    },
  }
}
