import type { CreationOrigin, CreationPort } from '../../application/creation/transition'
import type { CharacterRepository } from '../../application/persistence/character-repository'
import { CHARACTER_SCHEMA_VERSION, type CharacterRecord } from '../../application/persistence/character-record.ts'
import type { RepositoryError } from '../../application/persistence/repository-errors'
import { validateCharacter } from '../../application/persistence/validation/validate-character.ts'
import { validateCharacterRecord } from '../../application/persistence/validation/validate-record.ts'
import { run, type Session } from './indexeddb.ts'

const both = ['characters', 'settings']
const retired = (id: string) => ['retiredCharacterId', id]
const selection = 'activeCharacterId'
const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim()
function invalid(path: string): RepositoryError {
  const code = path === 'expectedRevision' ? 'INVALID_REVISION'
    : path === 'scope' ? 'INVALID_TYPE' : 'INVALID_IDENTIFIER'
  return { code: 'INVALID_DATA', errors: [{ path, code, message: 'Valor inválido en ' + path }] }
}

function malformed(path: string): RepositoryError {
  return { code: 'INVALID_DATA', errors: [{ path, code: 'INVALID_STRUCTURE', message: 'Estructura inválida' }] }
}

function readSelection<T>(s: Session<T>, next: (id: string | null) => void) {
  s.read(s.store('settings').openCursor(selection), cursor => {
    if (!cursor) return next(null)
    if (!validId(cursor.value)) return s.fail(invalid(selection))
    next(cursor.value)
  })
}

function lookup<T>(s: Session<T>, id: string, next: (record: CharacterRecord | null) => void) {
  s.read(s.store('characters').get(id), value => {
    if (value === undefined) return next(null)
    const parsed = validateCharacterRecord(value)
    if (parsed.valid === false) return s.fail({ code: 'INVALID_DATA', errors: parsed.errors })
    next(parsed.value)
  })
}

function write(s: Session<CharacterRecord>, record: CharacterRecord, create = false, after?: () => void) {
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
  after?.()
  s.finish(record)
}

function snapshotOf(input: CharacterRecord['character']) {
  let parsed
  try { parsed = validateCharacter(input) }
  catch { throw malformed('character') }
  if (parsed.valid === false) throw { code: 'INVALID_DATA', errors: parsed.errors } satisfies RepositoryError
  let character
  try { character = structuredClone(parsed.value) }
  catch (cause) {
    if (cause instanceof DOMException && cause.name === 'DataCloneError') throw malformed('character')
    throw { code: 'STORAGE_ERROR', cause } satisfies RepositoryError
  }
  return character
}

function insert(s: Session<CharacterRecord>, character: CharacterRecord['character'], after?: () => void) {
  const id = character.id
  s.read(s.store('settings').openCursor(retired(id)), mark => {
    if (mark && mark.value !== true) return s.fail(malformed('retiredCharacterId'))
    lookup(s, id, existing => {
      if (existing || mark) return s.fail({ code: 'DUPLICATE_ID', id })
      const now = new Date().toISOString()
      const record = { schemaVersion: CHARACTER_SCHEMA_VERSION, character, revision: 1,
        createdAt: now, updatedAt: now, deletedAt: null }
      write(s, record, true, after)
    })
  })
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
          if (parsed.valid === false) return s.fail({
            code: 'INVALID_DATA',
            errors: parsed.errors.map(issue => ({
              ...issue, path: 'characters[' + JSON.stringify(cursor.primaryKey) + '].' + issue.path,
            })),
          })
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
      const character = snapshotOf(input)
      if (expected === null) return run<CharacterRecord>(name, both, 'readwrite', s => insert(s, character))
      return change<CharacterRecord>(character.id, expected, false, ['characters'], (s, old) =>
        write(s, { ...old, character, revision: expected + 1, updatedAt: new Date().toISOString() }))
    },
    getActiveCharacterId() {
      return run<string | null>(name, both, 'readonly', s => {
        readSelection(s, id => {
          if (id === null) return s.finish(null)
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
        readSelection(s, active => {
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
      return change<void>(id, expected, true, both, s => {
        const settings = s.store('settings')
        s.read(settings.openCursor(retired(id)), mark => {
          if (mark) return s.fail(malformed('retiredCharacterId'))
          settings.add(true, retired(id))
          s.store('characters').delete(id)
        })
      })
    },
  }
}

// El marcador solo nace en una base nueva. Una base V2 antigua vacía
// sin marcador nunca constituye prueba de primera instalación.
export function loadSession(seed?: () => CharacterRecord['character'], name = 'uroboros-character') {
  return run<CharacterRecord | null | 'new'>(name, both, seed ? 'readwrite' : 'readonly', s => {
    const settings = s.store('settings')
    readSelection(s, id => {
      if (id !== null) return lookup(s, id, record => {
        if (!record || record.deletedAt !== null || record.character.id !== id)
          return s.fail({ code: 'INVALID_STATE', id })
        s.finish(record)
      })
      s.read(settings.get('firstInstall'), mark => {
        if (mark === undefined || mark === 'done') return s.finish(null)
        if (mark !== 'pending') return s.fail(malformed('firstInstall'))
        s.read(settings.count(), keys => {
          if (keys !== 1) return s.finish(null)
          s.read(s.store('characters').count(), count => {
            if (count) return s.finish(null)
            if (!seed) return s.finish('new')
            const character = seed()
            const now = new Date().toISOString()
            const record = { schemaVersion: CHARACTER_SCHEMA_VERSION, character,
              revision: 1, createdAt: now, updatedAt: now, deletedAt: null }
            const result = validateCharacterRecord(record)
            if (!result.valid) return s.fail({ code: 'INVALID_DATA', errors: result.errors })
            s.store('characters').add(record)
            settings.add(character.id, selection)
            settings.put('done', 'firstInstall')
            s.finish(result.value)
          })
        })
      })
    })
  }, true)
}

// Comprobar la selección dentro de la misma transacción evita que otra
// pestaña la cambie entre la comprobación y la escritura.
export function saveSession(character: CharacterRecord['character'], expected: number,
  name = 'uroboros-character') {
  const snapshot = structuredClone(character)
  const id = snapshot.id
  return run<CharacterRecord>(name, both, 'readwrite', s => readSelection(s, active => {
    if (active !== id) return s.fail({ code: 'INVALID_STATE', id })
    lookup(s, id, old => {
      if (!old || old.deletedAt !== null || old.character.id !== id)
        return s.fail({ code: 'INVALID_STATE', id })
      if (old.revision !== expected)
        return s.fail({ code: 'REVISION_CONFLICT', id, expected, actual: old.revision })
      write(s, { ...old, character: snapshot, revision: expected + 1, updatedAt: new Date().toISOString() })
    })
  }))
}

// El resultado se entrega en tx.oncomplete, junto con la selección confirmada.
export function selectSession(source: CharacterRecord | undefined, target: string,
  name = 'uroboros-character') {
  return run<CharacterRecord>(name, both, 'readwrite', s => readSelection(s, active => {
    const select = () => lookup(s, target, record => {
      if (!record) return s.fail({ code: 'NOT_FOUND', id: target })
      if (record.deletedAt !== null || record.character.id !== target)
        return s.fail({ code: 'INVALID_STATE', id: target })
      s.store('settings').put(target, selection)
      s.finish(record)
    })
    if (!source && active === null) return select()
    if (active === null || (source && source.character.id !== active))
      return s.fail({ code: 'INVALID_STATE', id: source?.character.id ?? target })
    lookup(s, active, original => {
      // Sin sesión solo se puede sustituir una referencia huérfana o en papelera.
      if (!source && (!original || original.deletedAt !== null)) return select()
      if (!source || !original || original.deletedAt !== null)
        return s.fail({ code: 'INVALID_STATE', id: active })
      if (original.revision !== source.revision)
        return s.fail({ code: 'REVISION_CONFLICT', id: active,
          expected: source.revision, actual: original.revision })
      select()
    })
  }))
}

function verifyOrigin(s: Session<CharacterRecord>, source: CreationOrigin, next: () => void) {
  readSelection(s, active => {
    if (source.kind === 'empty' || source.kind === 'first') {
      if (active !== null) return s.fail({ code: 'INVALID_STATE', id: active })
      return next()
    }
    if (!('id' in source) || !validId(source.id)) return s.fail(malformed('origin'))
    const id = source.id
    if (active !== id) return s.fail({ code: 'INVALID_STATE', id })
    lookup(s, id, original => {
      if (original && original.character.id !== id) return s.fail(malformed('origin'))
      if (source.kind === 'orphan' && (!original || original.deletedAt !== null)) return next()
      if (!original) return s.fail({ code: 'NOT_FOUND', id })
      if (source.kind !== 'selected' || original.deletedAt !== null) return s.fail({ code: 'INVALID_STATE', id })
      if (source.revision !== original.revision) return s.fail({
        code: 'REVISION_CONFLICT', id, expected: source.revision, actual: original.revision,
      })
      next()
    })
  })
}

export async function createAndSelectSession(origin: CreationOrigin, input: CharacterRecord['character'],
  name = 'uroboros-character') {
  const character = snapshotOf(input)
  const source = { ...origin }
  return run<CharacterRecord>(name, both, 'readwrite', s => {
    const settings = s.store('settings')
    const invalidState = () => s.fail({ code: 'INVALID_STATE', id: character.id })
    const create = () => insert(s, character, () => {
      settings.put(character.id, selection)
      if (source.kind === 'first') settings.put('done', 'firstInstall')
    })
    verifyOrigin(s, source, () => s.read(settings.openCursor('firstInstall'), mark => {
      if (mark && mark.value !== 'pending' && mark.value !== 'done') return s.fail(malformed('firstInstall'))
      if (source.kind !== 'first') return mark?.value === 'pending' ? invalidState() : create()
      if (mark?.value !== 'pending') return invalidState()
      s.read(settings.count(), keys => {
        if (keys !== 1) return invalidState()
        s.read(s.store('characters').count(), count => count ? invalidState() : create())
      })
    }))
  })
}

export function localCreation(name = 'uroboros-character'): CreationPort {
  return {
    async commit(origin, character) {
      try { return await createAndSelectSession(origin, character, name) }
      catch (error) {
        // run rechaza al fallar la apertura o en onabort, nunca por perder una respuesta.
        if (error && typeof error === 'object' && 'code' in error) return error as RepositoryError
        throw error
      }
    },
    inspect(id) {
      return run(name, both, 'readonly', s => readSelection(s, active =>
        lookup(s, id, record => {
          // La ausencia física no acredita que el identificador siga disponible.
          s.read(s.store('settings').openCursor(retired(id)), mark => {
            if (mark && (mark.value !== true || record)) return s.fail(malformed('retiredCharacterId'))
            s.finish({ active, record, retired: mark !== null })
          })
        })))
    },
  }
}
