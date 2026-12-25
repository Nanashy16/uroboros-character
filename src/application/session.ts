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
type Mode = 'start' | 'accept' | 'resume' | 'reload'

// El reducer mantiene el orden de las propiedades del registro validado.
const same = (a?: Character, b?: Character) => a === b || JSON.stringify(a) === JSON.stringify(b)

export function createSession(load: (accept: boolean) => Promise<CharacterRecord | null | 'new'>,
  save: (character: Character, revision: number) => Promise<CharacterRecord>) {
  let state: State = { status: 'loading' }
  let confirmed: CharacterRecord | undefined
  let started = false
  let closed = false
  let serial = 0
  let operation = 0
  let sending: Character | undefined
  let due = false
  let checkAfterSave = false
  let retryMode: Mode | 'save' = 'start'
  let idle: ReturnType<typeof setTimeout> | undefined
  let limit: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()
  const changed = () => !same(state.character, confirmed?.character)
  const blocked = () => ['error','conflict','loading'].includes(state.status)

  function publish(status: State['status'], character = state.character, code?: Code) {
    state = { status, character, code }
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
    const conflict = confirmed && ['REVISION_CONFLICT','INVALID_STATE','NOT_FOUND'].includes(code)
    publish(conflict ? 'conflict' : 'error', state.character, code)
  }

  async function read(mode: Mode) {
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
      if (!result || result === 'new') return publish(result === 'new' ? 'new' : 'empty')
      confirmed = result
      publish('saved', result.character)
    } catch (error) {
      if (operation !== token) return
      operation = 0
      fail(error, mode)
    }
  }

  function resume() {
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
      const result = await save(current, confirmed.revision)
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
    if (closed || !state.character || blocked()) return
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
    if (closed || state.code !== 'STORAGE_ERROR' || operation) return
    if (retryMode !== 'save') return read(retryMode)
    publish(changed() ? 'pending' : 'saved')
    return flush()
  }

  return {
    id: Symbol('session'),
    start() {
      if (started) return
      started = true
      return read('start')
    },
    accept: () => state.status === 'new' && read('accept'),
    reload: (discard: boolean) => {
      if (state.status === 'conflict' && (!changed() || discard)) return read('reload')
    },
    dispose() {
      closed = true
      operation = 0
      cancelTimers()
      listeners.clear()
    },
    dispatch, retry, flush, resume, hasChanges: () => changed() || !!sending,
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
