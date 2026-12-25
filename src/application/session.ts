import type { CharacterRecord } from './persistence/character-record'
import type { CharacterAction } from '../features/character/character-actions'
import { characterReducer } from '../features/character/character-reducer.ts'

type Character = CharacterRecord['character']
type State = {
  status: 'loading' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict' | 'empty'
  character?: Character
}

export function createSession(load: () => Promise<CharacterRecord | null>,
  save: (character: Character, revision: number) => Promise<CharacterRecord>) {
  let state: State = { status: 'loading' }
  let revision = 0
  let started = false
  let busy = false
  let dirty = false
  let due = false
  let idle: ReturnType<typeof setTimeout> | undefined
  let limit: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  function publish(status: State['status'], character = state.character) {
    state = { status, character }
    listeners.forEach(fn => fn())
  }

  async function start() {
    if (started) return
    started = true
    publish('loading')
    try {
      const record = await load()
      if (!record) return publish('empty')
      revision = record.revision
      publish('saved', record.character)
    } catch {
      publish('error')
    }
  }

  function cancelTimers() {
    clearTimeout(idle)
    clearTimeout(limit)
    limit = idle = undefined
  }

  async function flush() {
    const current = state.character
    if (!dirty || !current || state.status === 'conflict' || state.status === 'error') return
    cancelTimers()
    if (busy) {
      due = true
      return
    }
    busy = true
    dirty = due = false
    publish('saving')
    try {
      const result = await save(current, revision)
      revision = result.revision
    } catch (error) {
      busy = false
      dirty = true
      cancelTimers()
      const code = (error as {code?: string} | null)?.code
      publish(code === 'REVISION_CONFLICT' || code === 'INVALID_STATE' || code === 'NOT_FOUND'
        ? 'conflict' : 'error')
      return
    }
    busy = false
    if (due) return void flush()
    publish(dirty ? 'pending' : 'saved')
  }

  function dispatch(action: CharacterAction) {
    if (!state.character || state.status === 'conflict' || state.status === 'error') return
    const next = characterReducer(state.character, action)
    if (next === state.character) return
    dirty = true
    clearTimeout(idle)
    idle = setTimeout(flush, 500)
    limit ??= setTimeout(flush, 2000)
    publish('pending', next)
  }

  function retry() {
    if (state.status !== 'error') return
    if (!state.character) {
      started = false
      return start()
    }
    publish('pending')
    return flush()
  }

  return { start, dispatch, retry, flush, hasChanges: () => dirty || busy,
    snapshot: () => state,
    subscribe(fn: () => void) {
      listeners.add(fn)
      return () => { listeners.delete(fn) }
    },
  }
}
