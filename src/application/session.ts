import { convert, type Choice } from '../features/character/conversion.ts'
import { deserialize, serialize } from './exchange/codec.ts'
import { previewResource, type CommitResource } from '../features/character/resources.ts'
import { calculateCharacterStats } from '../domain/uroboros/rules/character-stats.ts'
import { selectionManager, type SelectionPort } from './recovery/selection.ts'
import { createRescue, stop, type RescuePort } from './recovery/rescue.ts'
import { createImporter } from './exchange/coordinator.ts'
import { equivalent, ImportError, type ImportPort } from './exchange/port.ts'
import type { ExportIntent, ExportPort } from './exchange/port'
import { captureUntilCancelled, checkCut, expectations, ExportError, verifySnapshot } from './exchange/export.ts'
import { createTrashCoordinator, type CreationGuard } from './trash-coordinator.ts'
import type { TrashPort } from './trash'
import { buildCharacterFromDraft } from './creation/build.ts'
import type { CharacterDraft } from './creation/draft'
import type { CreationOrigin, CreationPort, CreationResult } from './creation/transition'
import { validateCharacterRecord } from './persistence/validation/validate-record.ts'
import type { RepositoryError } from './persistence/repository-errors'
import type { CharacterRecord } from './persistence/character-record'
import type { CharacterAction } from '../features/character/character-actions'
import { characterReducer } from '../features/character/character-reducer.ts'

type Character = CharacterRecord['character']

type Code = RepositoryError['code']
type State = {
  status: 'loading' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict' | 'empty' | 'new'
  character?: Character
  code?: Code
}
type Mode = 'verifyCandidate' | 'start' | 'accept' | 'resume' | 'reload'

// El reducer mantiene el orden de las propiedades del registro validado.
const same = (a?: Character, b?: Character) => a === b || JSON.stringify(a) === JSON.stringify(b)

export function createSession(load: (accept: boolean) => Promise<CharacterRecord | null | 'new'>,
  save: (character: Character, revision: number, base?: Character, migrationBase?: CharacterRecord) => Promise<CharacterRecord>) {
  let state: State = { status: 'loading' }
  let confirmed: CharacterRecord | undefined
  let orphan: string | undefined
  let started = false
  let locked = false
  let closing = false
  let resumeTrash: (() => Promise<void>) | undefined
  let closeTrash: (() => void) | undefined
  let revalidate = false
  let wake: (() => void) | undefined
  let closed = false
  let generation = 0
  let serial = 0
  let operation = 0
  let sending: Character | undefined
  let due = false
  let checkAfterSave = false
  let retryMode: Mode | 'save' | 'recover' | 'discard' = 'start'
  let idle: ReturnType<typeof setTimeout> | undefined
  let limit: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  const changed = () => !same(state.character, confirmed?.character)
  const blocked = () => ['error','conflict','loading'].includes(state.status)

  function publish(status: State['status'], character = state.character, code?: Code) {
    state = { status, character, code }
    wake?.()
    listeners.forEach(fn => fn())
  }

  function cancelTimers() {
    clearTimeout(idle)
    clearTimeout(limit)
    limit = idle = undefined
    due = false
  }

  function fail(error: unknown, mode: typeof retryMode) {
    cancelTimers()
    checkAfterSave = false
    retryMode = mode
    const code = (error as {code?: Code} | null)?.code ?? 'STORAGE_ERROR'
    if (!confirmed) orphan = code === 'INVALID_STATE' ? (error as {id?: string}).id : undefined
    const conflict = confirmed && ['REVISION_CONFLICT','INVALID_STATE','NOT_FOUND'].includes(code)
    publish(conflict ? 'conflict' : 'error', state.character, code)
  }

  async function read(mode: Mode): Promise<void> {
    if (closed || operation) return
    const token = operation = ++serial
    if (mode !== 'resume' || blocked()) publish('loading')
    try {
      const result = await load(mode === 'accept')
      if (operation !== token) return
      operation = 0
      if (confirmed) {
        if (!result || result === 'new') return fail({code:'NOT_FOUND'}, mode)
        if (result.character.id !== confirmed.character.id || result.deletedAt != null)
          return fail({code:'INVALID_STATE'}, mode)
        if (mode === 'verifyCandidate') {
          // Una respuesta perdida puede ocultar una escritura ya confirmada.
          if (result.revision === confirmed.revision + 1 && equivalent(result.character, state.character)) {
            confirmed = result
            return publish('saved', result.character)
          }
          if (result.revision !== confirmed.revision || !equivalent(result.character, confirmed.character))
            return fail({code:'REVISION_CONFLICT'}, mode)
          publish('pending')
          return flush()
        }
        if (result.revision < confirmed.revision ||
            (mode !== 'reload' && result.revision !== confirmed.revision && changed()))
          return fail({code:'REVISION_CONFLICT'}, mode)
        if (mode !== 'reload' && result.revision === confirmed.revision) {
          publish(changed() ? 'pending' : 'saved')
          if (due || (changed() && !idle)) void flush()
          return
        }
      }
      cancelTimers()
      // Una revisión adoptada desde otra lectura invalida los intentos capturados.
      if (confirmed && result && result !== 'new' && confirmed.revision !== result.revision) {
        generation++
        invalidateExport()
      }
      orphan = undefined
      if (!result || result === 'new') return publish(result === 'new' ? 'new' : 'empty')
      confirmed = result
      publish('saved', result.character)
    } catch (error) {
      if (operation !== token) return
      operation = 0
      fail(error, mode)
    }
  }

  let exportView = new AbortController()
  let cancelCapture: (() => void) | undefined
  function invalidateExport() {
    const previous = exportView
    exportView = new AbortController()
    previous.abort()
    cancelCapture?.()
  }

  function resume() {
    invalidateExport()
    if (resumeTrash) return resumeTrash()
    if (locked) { revalidate = true; return }
    if (!started || closed || blocked()) return
    if (sending) checkAfterSave = true
    else return read('resume')
  }

  async function flush() {
    const current = state.character
    if (closed || blocked() || !confirmed || !current) return
    cancelTimers()
    if (operation) {
      due = !same(current, sending ?? confirmed.character)
      return
    }
    if (!changed()) return
    const token = operation = ++serial
    sending = current
    publish('saving')
    try {
      const migrating = confirmed.schemaVersion === 1 && 'assignments' in current.equipment
      const result = await save(current, confirmed.revision, confirmed.character, migrating ? structuredClone(confirmed) : undefined)
      if (migrating && operation === token) {
        const check = await load(false)
        if (!equivalent(check,result) || result.schemaVersion !== 2 || !equivalent(result.character,current))
          throw {code:'REVISION_CONFLICT'}
      }
      if (operation !== token) return
      operation = 0
      sending = undefined
      if (result.character.id !== current.id || result.revision !== confirmed.revision + 1)
        return fail({code:'INVALID_STATE'}, 'save')
      confirmed = result
    } catch (error) {
      if (operation !== token) return
      operation = 0
      sending = undefined
      fail(error, 'save')
      return
    }
    if (!changed()) cancelTimers()
    publish(changed() ? 'pending' : 'saved')
    if (checkAfterSave) {
      checkAfterSave = false
      return resume()
    }
    if (due) void flush()
  }

  function dispatch(action: CharacterAction) {
    if (locked || closing || closed || !state.character || blocked()) return
    if (confirmed?.schemaVersion === 1 && 'assignments' in state.character.equipment) return
    const next = characterReducer(state.character, action)
    if (same(next, state.character)) return
    if (same(next, sending ?? confirmed?.character)) {
      cancelTimers()
      return publish(sending ? 'saving' : 'saved', next)
    }
    clearTimeout(idle)
    idle = setTimeout(flush, 500)
    limit ??= setTimeout(flush, 2000)
    publish('pending', next)
  }

  function retry() {
    if (locked || closed || state.code !== 'STORAGE_ERROR' || operation) return
    if (retryMode === 'recover' || retryMode === 'discard') return recover(retryMode === 'discard')
    if (retryMode !== 'save') return read(retryMode)
    if (confirmed && (state.character?.progression !== confirmed.character.progression ||
        state.character?.inventory !== confirmed.character.inventory ||
        (state.character && "assignments" in state.character.equipment && state.character.equipment !== confirmed.character.equipment) ||
        state.character?.resources !== confirmed.character.resources)) return read('verifyCandidate')
    publish(changed() ? 'pending' : 'saved')
    return flush()
  }

  // Un único consumidor espera publicaciones reales de read/flush. Mientras
  // tanto no puede entrar ninguna edición ni comenzar una segunda transición.
  async function drain() {
    cancelTimers()
    while (operation || (changed() && !blocked())) {
      if (operation) {
        await new Promise<void>(resolve => { wake = resolve })
        wake = undefined
      } else await flush()
    }
    return !changed() && !sending && !blocked()
  }

  function release() {
    locked = false
    if (closing) return void dispose()
    if (revalidate) {
      revalidate = false
      void resume()
    }
  }

  async function dispose() {
    closing = true
    invalidateExport()
    listeners.clear()
    if (closeTrash) return closeTrash()
    if (locked) return
    if (confirmed && (operation || changed())) {
      locked = true
      await drain()
      locked = false
      if (changed()) return
    }
    closed = true
    operation = 0
    cancelTimers()
  }

  async function select(target: string,
    commit: (source: CharacterRecord | undefined, id: string) => Promise<CharacterRecord>) {
    if (locked || closed || closing) return false
    if (confirmed?.character.id === target) return true
    const origin = confirmed?.character.id
    const epoch = generation
    const recovery = !confirmed && state.code === 'INVALID_STATE'
    if (!confirmed && !recovery && state.status !== 'empty') return false
    locked = true
    try {
      if (!recovery && !await drain()) return false
      // Los guardados propios avanzan la revisión, nunca la identidad.
      if (closing || generation !== epoch || confirmed?.character.id !== origin ||
          (!confirmed && !recovery && state.status !== 'empty')) return false
      const record = await commit(confirmed, target)
      if (closing) return false
      if (record.character.id !== target || record.deletedAt !== null) {
        fail({code:'INVALID_STATE'}, 'resume')
        return false
      }
      adopt(record)
      return true
    } catch (error) {
      const issue = error as Partial<RepositoryError>
      if (issue?.code === 'REVISION_CONFLICT' ||
          (issue?.code === 'INVALID_STATE' && issue.id === confirmed?.character.id))
        fail(error, 'resume')
      throw error
    } finally { release() }
  }

  function creationOrigin(): CreationOrigin | undefined {
    if (confirmed && !blocked())
      return { kind: 'selected', id: confirmed.character.id, revision: confirmed.revision }
    if (confirmed) return
    if (orphan && (state.status === 'empty' || state.code === 'INVALID_STATE'))
      return { kind: 'orphan', id: orphan }
    if (state.status === 'new') return { kind: 'first' }
    if (state.status === 'empty') return { kind: 'empty' }
  }

  // Capturar al abrir el intento. Solo puede avanzar la revisión por guardados propios.
  function creator(id: string, port: CreationPort) {
    const epoch = generation
    // resume conserva el origen visible. La lectura bloquea la confirmación,
    // pero no la captura. Al terminar se vuelven a comprobar generación y origen.
    const captured = locked ? undefined : creationOrigin()
    const identity = (origin?: CreationOrigin) => origin && 'id' in origin ? origin.id : undefined
    const current = (origin?: CreationOrigin) => epoch === generation && origin && captured &&
      origin.kind === captured.kind && identity(origin) === identity(captured)
    return async (draft: CharacterDraft): Promise<CreationResult> => {
      if (locked || closing || closed || !current(creationOrigin()) || (operation && !sending))
        return { status: 'blocked', id }
      const built = buildCharacterFromDraft(draft, id)
      if (!built.ok) return { status: 'invalid', id, issues: built.issues }
      locked = true
      try {
        if (captured?.kind !== 'orphan' && !await drain()) return { status: 'drain', id }
        if (closing) return { status: 'closed', id }
        const origin = creationOrigin()
        if (!origin || !current(origin)) return { status: 'blocked', id }

        const matches = (record: CharacterRecord | null) => record !== null &&
          validateCharacterRecord(record).valid && record.revision === 1 && record.deletedAt === null &&
          record.createdAt === record.updatedAt && same(record.character, built.character)
        let result
        try { result = await port.commit(origin, structuredClone(built.character)) }
        catch { /* respuesta perdida, comprobar sin repetir la inserción */ }
        if (closing || generation !== epoch) return { status: 'closed', id }
        if (result && 'code' in result) {
          if (['INVALID_STATE', 'REVISION_CONFLICT', 'NOT_FOUND'].includes(result.code)) {
            fail({ code: result.code }, 'resume')
          }
          return { status: 'aborted', id, error: result }
        }
        if (result && matches(result)) {
          adopt(structuredClone(result))
          return { status: 'created', id }
        }

        // Ni siquiera la igualdad del contenido demuestra la autoría sin un recibo persistente.
        let matchingSelection = null
        try {
          const observed = await port.inspect(id)
          matchingSelection = observed.active === id && matches(observed.record)
        } catch { /* tampoco hay evidencia de lectura */ }
        if (closing || generation !== epoch) return { status: 'closed', id }
        generation++
        invalidateExport()
        fail({ code: 'INVALID_STATE' }, 'recover')
        return { status: 'uncertain', id, matchingSelection }
      } finally { release() }
    }
  }

  function adopt(record: CharacterRecord | null, missing?: string) {
    orphan = missing
    cancelTimers()
    generation++
    invalidateExport()
    confirmed = record ?? undefined
    state = record ? {status:'saved', character:record.character} : {status:'empty'}
    listeners.forEach(fn => fn())
  }

  // Solo la acción explícita de recuperación puede adoptar otra identidad.
  async function recover(discard = false) {
    if (locked || closed || closing || operation || (changed() && !discard)) return
    locked = true
    invalidateExport()
    publish('loading')
    try {
      const record = await load(false)
      if (closing) return
      if (record === 'new') {
        if (confirmed) throw {code:'INVALID_STATE'}
        orphan = undefined
        generation++
        publish('new')
        return
      }
      adopt(record)
    } catch (error) {
      // La autorización solo se consume al resolver la lectura. Un fallo de
      // almacenamiento conserva el borrador y reintenta esta misma operación.
      if ((error as RepositoryError)?.code === 'INVALID_STATE' && (discard || !changed()))
        adopt(null, (error as {id?: string}).id)
      else fail(error, discard ? 'discard' : 'recover')
    } finally { release() }
  }

  // Un consumidor por vista. La vista se renueva tras cambiar de sesión o reanudar.
  function rescue(port: RescuePort, guard: CreationGuard) {
    const epoch = generation
    const view = exportView.signal
    const origin = confirmed
    const initial = state
    return createRescue(async (id, signal) => {
      function check() {
        if (view.aborted || closing || closed) stop('039')
        signal.throwIfAborted()
        if (sending || changed() || state.status === 'pending' || state.status === 'saving') stop('018')
        if (generation !== epoch || origin !== confirmed || initial !== state) stop('035')
        const unloaded = state.status === 'error' && !confirmed && retryMode === 'start'
        if (operation || !(unloaded || state.status === 'saved' || state.status === 'empty')) stop('018')
        let status
        try { status = guard() } catch { stop('021') }
        if (status === 'unknown') stop('021')
        if (status === 'uncertain') stop('022')
        if (status !== 'idle') stop('018')
      }
      if (locked) throw new ExportError('BUSY')
      locked = true
      let cancel: () => void = () => {}
      try {
        check()
        const aborted = new Promise<never>((_, reject) => {
          cancel = () => reject(new ExportError('CANCELLED'))
          signal.addEventListener('abort', cancel, { once: true })
        })
        const cut = await Promise.race([port.captureAvailable(id, signal), aborted])
        check()
        if (origin && (origin.character.id !== cut.selected || cut.selection !== 'available' ||
            (origin.character.id === id && !equivalent(origin, cut.record)))) stop('035')
        if (state.status === 'empty' && cut.selection !== 'none') stop('035')
        if (orphan && orphan !== cut.selected) stop('035')
        return cut
      } finally {
        signal.removeEventListener('abort', cancel)
        release()
      }
    }, view)
  }

  function correction(port: SelectionPort, guard: CreationGuard) {
    const view = exportView.signal
    const initial = state
    const epoch = generation
    return selectionManager(port, epoch, view, () => {
      if (locked) throw new ExportError('BUSY')
      locked = true
      return {
        release,
        adoptEmpty: () => adopt(null),
        check(id?: string) {
          const unloaded = state.status === 'error' && retryMode === 'start'
          if (closing || closed || view.aborted || generation !== epoch || initial !== state ||
              operation || sending || changed() || guard() !== 'idle' ||
              !(unloaded || state.status === 'empty' || state.status === 'saved') ||
              (id !== undefined && (confirmed || (!unloaded && !orphan) || (orphan && orphan !== id))))
            throw new ExportError('BUSY')
        },
      }
    })
  }

  function exporter(port: ExportPort, creation: CreationGuard, clock = () => new Date()) {
    const epoch = generation
    const view = exportView.signal
    const available = () => {
      try { return creation() === 'idle' } catch { return false }
    }
    return async (intent: ExportIntent, signal?: AbortSignal) => {
      const current = () => {
        if (closing || closed || signal?.aborted || view.aborted)
          throw new ExportError('CANCELLED')
        if (epoch !== generation) throw new ExportError('ER07-17')
        if (!available()) throw new ExportError('BUSY')
      }
      current()
      if (locked || (operation && !sending) || orphan || state.status === 'new') throw new ExportError('BUSY')
      if (blocked()) throw new ExportError(state.status === 'conflict' ? 'ER07-17' :
        state.status === 'error' ? 'ER07-16' : 'BUSY')
      const { kind } = intent
      const target = kind === 'character' ? intent.id : null
      const expected = expectations(intent, confirmed)
      const controller = new AbortController()
      const cancel = () => controller.abort()
      signal?.addEventListener('abort', cancel, { once: true })
      cancelCapture = cancel
      locked = true
      let records
      try {
        // Nunca interrumpir una escritura propia, ni siquiera al cancelar.
        const clean = await drain()
        current()
        if (!clean) throw new ExportError(state.status === 'conflict' ? 'ER07-17' : 'ER07-16')
        const cut = await captureUntilCancelled(port, target, controller.signal)
        current()
        records = checkCut(cut, expected, confirmed)
      } catch (error) {
        current()
        if (error instanceof ExportError) throw error
        const code = (error as Partial<RepositoryError>)?.code
        if (code === 'INVALID_DATA') throw new ExportError('INVALID')
        if (code === 'INVALID_STATE' || code === 'NOT_FOUND') throw new ExportError('ER07-17')
        throw new ExportError('STORAGE')
      } finally {
        signal?.removeEventListener('abort', cancel)
        cancelCapture = undefined
        release()
      }
      current()
      return verifySnapshot(kind, records, clock, view)
    }
  }

  let imports: ReturnType<typeof createImporter> | undefined
  function importer(port: ImportPort, creation: CreationGuard, generate?: () => string, clock?: () => Date) {
    function context() {
      let idle = false
      try { idle = creation() === 'idle' } catch { /* guardia no disponible */ }
      if (!idle || closing || closed || blocked() || orphan || state.status === 'new' ||
          (operation && !sending)) throw new ImportError(21)
      return { signal: exportView.signal, active: structuredClone(confirmed ?? null) }
    }
    imports ??= createImporter(port, () => {
      if (locked) throw new ImportError(21)
      return context()
    }, async (origin, send) => {
      if (locked) throw new ImportError(21)
      context()
      if (origin.signal.aborted) throw new ImportError(23)
      locked = true
      try {
        if (!await drain()) throw new ImportError(21)
        if (origin.signal.aborted || !equivalent(context().active, origin.active)) throw new ImportError(23)
        return await send()
      } finally {
        try {
          while (revalidate && !closing && !blocked()) {
            revalidate = false
            const current = await load(false)
            if (!closing && !revalidate && !equivalent(current, confirmed ?? null))
              fail({ code: 'INVALID_STATE' }, 'recover')
          }
        } catch (error) {
          if (!closing) fail(error, 'recover')
        } finally { release() }
      }
    }, generate, clock)
    return imports
  }

  // Un coordinador por generación visible. La reserva comparte el único
  // consumidor de drain con select, creator, recover y dispose.
  function trash(port: TrashPort, creation: CreationGuard) {
    const epoch = generation
    return createTrashCoordinator(port, creation, async request => {
      if (epoch !== generation || locked || closing || closed || blocked() ||
          (operation && !sending) || (!confirmed && (state.status !== 'empty' || orphan))) return 'blocked'
      const origin = confirmed?.character.id
      if (origin === request.id && confirmed?.revision !== request.revision) return 'stale'
      locked = true
      let held = true
      let resumes = 0
      let checkReady: (() => Promise<void>) | undefined
      // Invalidar primero la intención, pero mantener locked hasta verificar
      // el origen. Una lectura ordinaria de resume ya admitiría ediciones.
      async function finish(verify = false) {
        if (!held) return
        held = false
        resumeTrash = undefined
        closeTrash = undefined
        revalidate ||= verify
        try {
          while (revalidate && !closing && !blocked()) {
            revalidate = false
            const current = await load(false)
            if (closing || revalidate) continue
            if (current === 'new' || current?.character.id !== confirmed?.character.id || current?.deletedAt)
              fail({ code: 'INVALID_STATE' }, 'recover')
            else if (current?.revision !== confirmed?.revision || !same(current?.character, confirmed?.character))
              fail({ code: 'REVISION_CONFLICT' }, 'recover')
          }
        } catch (error) {
          if (!closing) fail(error, 'recover')
        } finally { release() }
      }
      try {
        if (!await drain() || closing || generation !== epoch || origin !== confirmed?.character.id) {
          await finish()
          return 'drain'
        }
        // Desde aquí no queda ninguna escritura propia. Al desmontar se
        // invalida la reserva incluso si el usuario no llegó a confirmar.
        closeTrash = () => { void finish() }
        resumeTrash = async () => {
          resumes++
          revalidate = true
          await checkReady?.()
        }
        return {
          onResume(check) { checkReady = check },
          async inspect(recovering = false) {
            // Una lectura anterior al último resume no satisface la petición.
            // Ante incertidumbre solo el coordinador decide cuándo reintentar.
            try {
              for (;;) {
                const version = resumes
                const view = await port.inspect(request.id)
                if (!held || closing) return view
                if (version !== resumes) continue
                revalidate = false
                return view
              }
            } catch (error) {
              if (held && !closing && revalidate && !recovering) fail(error, 'recover')
              throw error
            }
          },
          conflict() {
            if (held && !closing) fail({ code: 'INVALID_STATE' }, 'recover')
          },
          source: confirmed ? structuredClone(confirmed) : null,
          live: () => held && !closing && !closed,
          install(record) {
            if (!held || closing || closed) return
            if (record?.character.id !== confirmed?.character.id || record?.revision !== confirmed?.revision)
              adopt(record ? structuredClone(record) : null)
          },
          finish,
        }
      } catch (error) {
        await finish()
        throw error
      }
    })
  }

  function sheetEditor() {
    const current = generation
    const record = confirmed
    const base = state.character
    return (action: Extract<CharacterAction, { type: 'INVENTORY' | 'BUY_POINT' | 'GRANT_XP' | 'EDIT_EXPERIENCE' | 'EDIT_ATTRIBUTES' | 'EDIT_IDENTITY' }>) => {
      if (!base || base !== state.character || current !== generation ||
          record !== confirmed || state.status !== 'saved') return false
      dispatch(action)
      return state.character !== base
    }
  }

  return {
    id: Symbol('session'),
    start() {
      if (started) return
      started = true
      return read('start')
    },
    accept: () => !locked && !closing && state.status === 'new' && read('accept'),
    reload: (discard: boolean) => {
      if (!locked && state.status === 'conflict' && (!changed() || discard)) return read('reload')
    },
    dispose, select, recover, creator, trash, exporter, importer, rescue, correction,
    captureCreation(id:string, port:CreationPort) {
      const origin=creationOrigin()
      if(!origin || locked || closing || closed) return
      return {id,origin,confirm:creator(id,port)}
    },
    selector(commit: Parameters<typeof select>[1]) {
      const epoch = generation
      const origin = confirmed?.character.id
      return (id: string) => epoch === generation && origin === confirmed?.character.id
        ? select(id, commit) : Promise.resolve(false)
    },
    identityEditor() {
      const apply = sheetEditor()
      const base = state.character
      return (draft: import('../features/character/identity').IdentityDraft) =>
        !!base && apply({ type: 'EDIT_IDENTITY', base, draft })
    },
    resourceEditor(key: 'health' | 'mana'): CommitResource {
      const record = confirmed
      const epoch = generation
      const base = state.character
      const snapshot = JSON.stringify(base)
      const revision = record?.revision
      return (mode, input) => {
        if (!base || !record || base !== state.character || state.status !== 'saved' ||
            epoch !== generation || record !== confirmed || revision !== record.revision ||
            snapshot !== JSON.stringify(base)) return false
        const stats = calculateCharacterStats(base)
        const maximum = key === 'health' ? stats.maxHealth : stats.maxMana
        const { result } = previewResource(base.resources[key].current, maximum, mode, input)
        if (result === undefined || result === base.resources[key].current) return false
        dispatch({ type: key === 'health' ? 'SET_HEALTH' : 'SET_MANA', value: result })
        return state.character !== base
      }
    },
    conversionEditor() {
      const record = confirmed
      const base = state.character
      const epoch = generation
      if (!base || !record || record.schemaVersion !== 1 || state.status !== 'saved' ||
        record.deletedAt !== null || !equivalent(record.character,base)) return
      const snapshot = structuredClone(record)
      const valid = () => !locked && !closed && !closing && !operation && state.status === 'saved' &&
        epoch === generation && record === confirmed && base === state.character &&
        equivalent(snapshot,record) && equivalent(snapshot.character,base)
      return (bytes: Uint8Array) => {
        const {document} = deserialize(bytes)
        if (document.formatVersion !== 1 || document.kind !== 'character' ||
          !equivalent(document.records[0],snapshot)) return
        return (choices: Choice[]) => {
          if (!valid()) return false
          const candidate = convert(base, choices)
          if (typeof candidate === 'string') return false
          serialize({...document,formatVersion:2,records:[{...snapshot,deletedAt:null,schemaVersion:2,
            character:candidate,revision:snapshot.revision+1,updatedAt:new Date().toISOString()}]})
          if (!valid()) return false
          publish('pending',candidate)
          void flush()
          return true
        }
      }
    },
    inventoryEditor(): import('../features/character/inventory').InventoryCommit {
      const apply = sheetEditor()
      const base = state.character
      const snapshot = JSON.stringify(base)
      const revision = confirmed?.revision
      return (move, accepted) =>
        !!base && revision === confirmed?.revision && snapshot === JSON.stringify(base) &&
        apply({ type: 'INVENTORY', base, move, confirmed: accepted })
    },
    purchaseEditor() {
      const apply = sheetEditor()
      const base = state.character
      const snapshot = JSON.stringify(base)
      const revision = confirmed?.revision
      return (target: import('../features/character/purchase').Purchase, accepted = false) =>
        !!base && revision === confirmed?.revision && snapshot === JSON.stringify(base) &&
        apply({ type: 'BUY_POINT', base, target, accepted })
    },
    grantEditor() {
      const apply = sheetEditor()
      const base = state.character
      return (destination: import('../features/character/experience').Grant) =>
        !!base && apply({ type: 'GRANT_XP', base, destination })
    },
    experienceEditor() {
      const apply = sheetEditor()
      const base = state.character
      return (draft: import('../features/character/experience').ExperienceDraft) =>
        !!base && apply({ type: 'EDIT_EXPERIENCE', base, draft })
    },
    attributeEditor() {
      const apply = sheetEditor()
      const base = state.character
      return (draft: import('../features/character/attributes').AttributeDraft, accepted: boolean) =>
        !!base && apply({ type: 'EDIT_ATTRIBUTES', base, draft, accepted })
    },
    forCurrentCharacter() {
      const current = generation
      return (action: CharacterAction) => {
        if (generation === current) dispatch(action)
      }
    },
    dispatch, retry, flush, resume, hasChanges: () => changed() || !!sending,
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
