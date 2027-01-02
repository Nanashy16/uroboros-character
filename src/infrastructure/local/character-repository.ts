import { equivalent, ImportError, type ImportPort, type ImportView } from '../../application/exchange/port.ts'
import type { ExportPort } from '../../application/exchange/port'
import { limits } from '../../application/exchange/format.ts'
import { ExportError } from '../../application/exchange/export.ts'
import type { TrashCommand, TrashPort, TrashSnapshot, TrashTarget } from '../../application/trash'
import type { CreationOrigin, CreationPort } from '../../application/creation/transition'
import type { CharacterRepository } from '../../application/persistence/character-repository'
import { schemaOf, type CharacterRecord } from '../../application/persistence/character-record.ts'
import type { RepositoryError } from '../../application/persistence/repository-errors'
import { validate } from '../../application/persistence/validation/validation-helpers.ts'
import { characterV2Schema, validateCharacter } from '../../application/persistence/validation/validate-character.ts'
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
  try {
    const equipment = input && Object.getOwnPropertyDescriptor(input,'equipment')?.value
    parsed = equipment && Object.hasOwn(equipment,'assignments')
      ? validate(input, characterV2Schema) : validateCharacter(input)
  }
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
      const record: CharacterRecord = { schemaVersion: schemaOf(character), character, revision: 1,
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
        readSelection(s, active => {
          transition(s, old, true, active === id)
        })
      })
    },
    restore(id, expected) {
      return change<CharacterRecord>(id, expected, true, ['characters'], (s, old) =>
        transition(s, old, false, false))
    },
    deletePermanently(id, expected) {
      return change<void>(id, expected, true, both, s => {
        const settings = s.store('settings')
        s.read(settings.openCursor(retired(id)), mark => {
          if (mark) return s.fail(malformed('retiredCharacterId'))
          retire(s, id)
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
            const record: CharacterRecord = { schemaVersion: schemaOf(character), character,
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
  name = 'uroboros-character', base?: CharacterRecord['character'], migrationBase?: CharacterRecord) {
  const snapshot = structuredClone(character)
  const id = snapshot.id
  return run<CharacterRecord>(name, both, 'readwrite', s => readSelection(s, active => {
    if (active !== id) return s.fail({ code: 'INVALID_STATE', id })
    lookup(s, id, old => {
      if (!old || old.deletedAt !== null || old.character.id !== id)
        return s.fail({ code: 'INVALID_STATE', id })
      if (old.revision !== expected || (base && !equivalent(old.character, base)))
        return s.fail({ code: 'REVISION_CONFLICT', id, expected, actual: old.revision })
      if (schemaOf(snapshot) !== old.schemaVersion &&
        (old.schemaVersion !== 1 || !base || !equivalent(old,migrationBase)))
        return s.fail({ code: 'INVALID_STATE', id })
      write(s, { ...old, schemaVersion: schemaOf(snapshot), character: snapshot, revision: expected + 1, updatedAt: new Date().toISOString() })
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
        observe(s, id, target => {
          if (target.state === 'invalid-mark' || target.state === 'collision')
            return s.fail(malformed('retiredCharacterId'))
          s.finish({ active, record: target.record, retired: target.state === 'retired' })
        })))
    },
  }
}

function transition(s: Session<CharacterRecord>, old: CharacterRecord, move: boolean, clear: boolean) {
  if (clear) s.store('settings').delete(selection)
  const now = new Date().toISOString()
  write(s, { ...old, updatedAt: now, deletedAt: move ? now : null, revision: old.revision + 1 })
}

function retire<T>(s: Session<T>, id: string) {
  s.store('settings').add(true, retired(id))
  s.store('characters').delete(id)
}

function observe<T>(s: Session<T>, id: string, next: (value: TrashTarget) => void) {
  lookup(s, id, record => {
    if (record && record.character.id !== id) return s.fail(malformed('character.id'))
    s.read(s.store('settings').openCursor(retired(id)), mark => {
      if (mark && mark.value !== true) return next({ state: 'invalid-mark', record: null })
      if (mark) return next({ state: record ? 'collision' : 'retired', record: null })
      if (!record) return next({ state: 'missing', record: null })
      next({ state: record.deletedAt === null ? 'available' : 'trash', record })
    })
  })
}

function snapshot<T>(s: Session<T>, id: string, next: (value: TrashSnapshot) => void) {
  readSelection(s, active => observe(s, id, target => {
    if (active === null) return next({ target, active: null })
    const finish = (source: TrashTarget) => next({
      target, active: { id: active, record: source.state === 'available' ? source.record : null },
    })
    if (active === id) return finish(target)
    observe(s, active, finish)
  }))
}

function validateCommand({ operation, id, revision, active }: TrashCommand) {
  if (operation !== 'move' && operation !== 'restore' && operation !== 'delete') return malformed('operation')
  if (!validId(id)) return invalid('id')
  if (!Number.isSafeInteger(revision) || revision < 1) return invalid('expectedRevision')
  if (active === null) return
  if (!validId(active?.id) || !Number.isSafeInteger(active.revision) || active.revision < 1 ||
      (active.id === id && (operation !== 'move' || revision !== active.revision))) return malformed('active')
}

function authorize(command: TrashCommand, view: TrashSnapshot): RepositoryError | undefined {
  const { active, id, revision, operation } = command
  const { target } = view
  if (active?.id !== view.active?.id) return { code: 'INVALID_STATE', id: active?.id ?? id }
  if (active) {
    const source = view.active?.record
    if (!source) return { code: 'INVALID_STATE', id: active.id }
    if (source.revision !== active.revision) return {
      code: 'REVISION_CONFLICT', id: active.id, expected: active.revision, actual: source.revision,
    }
  }
  if (target.state === 'collision' || target.state === 'invalid-mark') return malformed('retiredCharacterId')
  if (!target.record) return { code: 'NOT_FOUND', id }
  if (target.record.revision !== revision)
    return { code: 'REVISION_CONFLICT', id, expected: revision, actual: target.record.revision }
  if ((operation === 'move') !== (target.state === 'available')) return { code: 'INVALID_STATE', id }
  if (operation !== 'delete' && revision === Number.MAX_SAFE_INTEGER) return invalid('expectedRevision')
}

export function localTrash(name = 'uroboros-character'): TrashPort {
  return {
    async inspect(id) {
      if (!validId(id)) throw invalid('id')
      return run(name, both, 'readonly', s => snapshot(s, id, s.finish), 'existing')
    },
    async commit(input) {
      let command: TrashCommand
      try {
        const { operation, id, revision, active } = input
        command = { operation, id, revision, active: active === null ? null : { ...active } }
      } catch { return { status: 'rejected', error: malformed('command') } }
      const error = validateCommand(command)
      if (error) return { status: 'rejected', error }
      const { id, operation, active } = command
      const clear = active?.id === id
      let started = false
      try {
        const record = await run<CharacterRecord | null>(name, both, 'readwrite', s => {
          started = true
          snapshot(s, id, view => {
            const failure = authorize(command, view)
            if (failure) return s.fail(failure)
            if (operation === 'delete') {
              retire(s, id)
              return s.finish(null)
            }
            transition(s, view.target.record!, operation === 'move', clear)
          })
        }, 'existing')
        return { status: 'confirmed', command, record, selected: clear ? null : active?.id ?? null }
      } catch (cause) {
        // run solo rechaza por apertura, inicio u onabort. No inferir aborto de una respuesta perdida.
        if (!cause || typeof cause !== 'object' || !('code' in cause)) return { status: 'uncertain', cause }
        const error = cause as RepositoryError
        return { status: started && error.code === 'STORAGE_ERROR' ? 'aborted' : 'rejected', error }
      }
    },
  }
}

// Cota inferior del JSON compacto de un registro plano ya validado.
// Evita acumular cientos de fichas gigantes hasta llegar al serializador.
// El cómputo exacto UTF-8 y la política completa siguen en ExchangeV1.
function minimumSize(value: unknown): number {
  if (typeof value === 'string') return value.length + 2
  if (value === null || typeof value !== 'object') return 1
  let size = 2
  if (Array.isArray(value)) {
    for (const item of value) size += minimumSize(item)
  } else {
    for (const [key, item] of Object.entries(value)) size += key.length + 3 + minimumSize(item)
  }
  return size
}

// El cursor entrega clones aislados. No abrir una conexión por ficha ni
// prolongar la transacción durante la codificación o el gesto de descarga.
export function localExport(name = 'uroboros-character'): ExportPort {
  return {
    async capture(target, signal) {
      if (target !== null && !validId(target)) throw invalid('id')
      let excessive = false
      const result = await run<Awaited<ReturnType<ExportPort['capture']>>>(name, both, 'readonly', s => {
        const records: CharacterRecord[] = []
        const stop = () => s.fail(malformed('snapshot'))
        if (signal.aborted) return stop()
        if (target !== null) {
          return snapshot(s, target, view => {
            if (view.active && !view.active.record) return s.fail({ code: 'INVALID_STATE', id: view.active.id })
            if (view.target.state !== 'available') return s.fail({ code: 'INVALID_STATE', id: target })
            s.finish({ active: view.active?.record ?? null, records: [view.target.record] })
          })
        }
        readSelection(s, selected => {
          let remaining: number = limits.collection
          let active: CharacterRecord | null = null
          s.read(s.store('characters').openCursor(), cursor => {
            if (signal.aborted) return stop()
            if (!cursor) {
              if (selected !== null && !active) return s.fail({ code: 'INVALID_STATE', id: selected })
              return s.finish({ active, records })
            }
            const parsed = validateCharacterRecord(cursor.value)
            if (!parsed.valid || parsed.value.character.id !== cursor.primaryKey) return stop()
            const row = parsed.value
            const id = row.character.id
            s.read(s.store('settings').openCursor(retired(id)), mark => {
              if (mark) return stop()
              if (row.deletedAt === null) {
                remaining -= minimumSize(row)
                if (remaining < 0 || records.length >= limits.records) {
                  excessive = true
                  return stop()
                }
                if (selected === id) active = row
                records.push(row)
              }
              cursor.continue()
            })
          })
        })
      }, 'existing').catch(error => {
        if (excessive) throw new ExportError('ER07-05')
        throw error
      })
      return result
    },
  }
}

const comparable = (name: string) => name.trim().normalize('NFC').toLowerCase()

// El mismo recorrido produce los avisos y los revalida bajo el bloqueo de escritura.
function inspectImport<T>(s: Session<T>, source: CharacterRecord, next: (view: ImportView) => void) {
  const id = source.character.id
  const name = comparable(source.character.identity.name)
  const corrupt = () => s.fail(malformed('import'))
  snapshot(s, id, ({ active, target }) => {
    if ((active && !active.record) || target.state === 'collision' || target.state === 'invalid-mark')
      return corrupt()
    const view: ImportView = {
      active: active?.record ?? null, original: active?.id === id ? 'selected' : target.state, matches: [],
    }
    s.read(s.store('characters').openCursor(), cursor => {
      if (!cursor) return next(view)
      const parsed = validateCharacterRecord(cursor.value)
      if (!parsed.valid || parsed.value.character.id !== cursor.primaryKey) return corrupt()
      const { character, revision, updatedAt, deletedAt } = parsed.value
      if (character.id !== id && comparable(character.identity.name) !== name) return cursor.continue()
      s.read(s.store('settings').openCursor(retired(character.id)), mark => {
        if (mark) return corrupt()
        view.matches.push({ id: character.id, name: character.identity.name, revision, updatedAt, deletedAt })
        cursor.continue()
      })
    })
  })
}

export function localImport(name = 'uroboros-character'): ImportPort {
  return {
    async inspect(source) {
      try {
        return await run<ImportView>(name, both, 'readonly', s =>
          inspectImport(s, source, s.finish), 'existing')
      } catch (error) {
        throw new ImportError((error as RepositoryError)?.code === 'INVALID_DATA' ? 28 : 30)
      }
    },
    async insert(input, preview, copy) {
      const [source, expected] = structuredClone([input, copy])
      const view = structuredClone(preview)
      const id = expected.character.id
      let rejection: ImportError | undefined
      let attempted = false
      try {
        await run<CharacterRecord>(name, both, 'readwrite', s => {
          const reject = (code: 22 | 23 | 25 | 28) => {
            rejection = new ImportError(code)
            s.fail(malformed('import'))
          }
          inspectImport(s, source, current => {
            if (!equivalent(current.active, view.active)) return reject(23)
            if (!equivalent(current, view)) return reject(22)
            if (id === source.character.id || !validId(id)) return reject(25)
            observe(s, id, target => {
              if (target.state === 'invalid-mark' || target.state === 'collision') return reject(28)
              if (target.state !== 'missing') return reject(25)
              if (expected.revision !== 1 || expected.deletedAt !== null ||
                  expected.createdAt !== expected.updatedAt ||
                  !equivalent(expected.character, { ...source.character, id }) ||
                  !validateCharacterRecord(expected).valid) return reject(28)
              attempted = true
              write(s, expected, true)
            })
          })
        }, 'existing')
      } catch (error) {
        if (rejection) throw rejection
        const failure = error as RepositoryError
        if (failure.code === 'DUPLICATE_ID') throw new ImportError(25)
        if (failure.code === 'INVALID_DATA') throw new ImportError(28)
        if (failure.code === 'STORAGE_ERROR' && (failure.cause as DOMException)?.name === 'QuotaExceededError')
          throw new ImportError(26)
        throw new ImportError(attempted ? 27 : 30)
      }
    },
    check(id) {
      return run<Awaited<ReturnType<ImportPort['check']>>>(name, both, 'readonly', s =>
        snapshot(s, id, ({ active, target }) => {
          if (target.state === 'collision' || target.state === 'invalid-mark' || (active && !active.record))
            return s.fail(malformed('import'))
          s.finish({ active: active?.record ?? null, record: target.record, retired: target.state === 'retired' })
        }), 'existing')
    },
  }
}
