import type { CharacterRecord } from './persistence/character-record'
import type { TrashCommand, TrashPort, TrashResult, TrashSnapshot } from './trash'

// C informa también de intentos en memoria o pendientes de comprobación.
export type CreationGuard = () => 'idle' | 'open' | 'uncertain' | 'unknown'
type Request = Omit<TrashCommand, 'active'>
interface Reservation {
  source: CharacterRecord | null
  live(): boolean
  onResume(check: () => Promise<void>): void
  conflict(): void
  install(record: CharacterRecord | null): void
  inspect(recovering?: boolean): Promise<TrashSnapshot>
  finish(verify?: boolean): Promise<void>
}
type Reserve = (request: Request) => Promise<Reservation | 'blocked' | 'stale' | 'drain'>
type Intent = Readonly<{ command: TrashCommand; record: CharacterRecord }>
type Outcome = Extract<TrashResult, { status: 'confirmed' | 'uncertain' }>
type Check = 'unchanged' | 'compatible' | 'subsequent' | 'missing' | 'inconsistent' | 'unreadable' | 'closed'
type Report = { status: Outcome['status']; check: Check; retryable: boolean; cause?: unknown }

function freeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child)
    Object.freeze(value)
  }
  return value
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function matches(view: TrashSnapshot, command: TrashCommand, lease: Reservation) {
  const { source } = lease
  if (view.active === null ? source !== null :
    view.active.id !== source?.character.id || !same(view.active.record, source)) {
    lease.conflict()
    return false
  }
  return view.target.state === (command.operation === 'move' ? 'available' : 'trash') &&
    view.target.record?.character.id === command.id && view.target.record.revision === command.revision
}

// Una revisión idéntica no puede describir dos contenidos diferentes.
// El orden de propiedades se conserva por la clonación estructurada de A.
function regressed(before: CharacterRecord, now: CharacterRecord) {
  return now.createdAt !== before.createdAt || now.revision < before.revision ||
    (now.revision === before.revision && !same(now, before))
}

function classify(intent: Intent, source: CharacterRecord | null, outcome: Outcome, view: TrashSnapshot): Check {
  const { command, record } = intent
  const { target, active } = view
  const current = target.record
  if (target.state === 'missing') return 'missing'
  if (target.state === 'collision' || target.state === 'invalid-mark') return 'inconsistent'
  if (active) {
    if (!active.record || active.record.character.id !== active.id || active.record.deletedAt !== null)
      return 'inconsistent'
    if (source && active.id === source.character.id && regressed(source, active.record)) return 'inconsistent'
  }
  if (current && (current.character.id !== command.id || regressed(record, current))) return 'inconsistent'

  const expectedActive = command.active?.id === command.id ? null : source
  const selected = active?.record ?? null
  if (outcome.status === 'confirmed') {
    if (command.operation === 'delete' && target.state !== 'retired') return 'inconsistent'
    if (current && (!outcome.record || regressed(outcome.record, current))) return 'inconsistent'
    return same(selected, expectedActive) && same(current, outcome.record) ? 'compatible' : 'subsequent'
  }
  if (same(current, record) && same(selected, source)) return 'unchanged'
  const compatible = command.operation === 'delete' ? target.state === 'retired' :
    current && current.revision === record.revision + 1 && same(current.character, record.character) &&
    (command.operation === 'move' ? current.deletedAt === current.updatedAt : current.deletedAt === null)
  return compatible && same(selected, expectedActive) ? 'compatible' : 'subsequent'
}

export function createTrashCoordinator(port: TrashPort, creation: CreationGuard, reserve: Reserve) {
  type Pending = { lease: Reservation; intent: Intent; phase: 'ready' | 'checking' | 'sending' | 'sent' | 'retry'; outcome?: Outcome }
  let pending: Pending | undefined

  function idle() {
    try { return creation() === 'idle' } catch { return false }
  }

  function end(p: Pending, verify = false) {
    if (pending === p) pending = undefined
    return p.lease.finish(verify)
  }

  async function prepare(input: Request) {
    if (!input) return { status: 'invalid' } as const
    const { id, revision, operation } = input
    if (typeof id !== 'string' || !id.trim() || !Number.isSafeInteger(revision) || revision < 1 ||
        !['move', 'restore', 'delete'].includes(operation)) return { status: 'invalid' } as const
    if (pending || !idle()) return { status: 'blocked' } as const
    const lease = await reserve({ id, revision, operation })
    if (typeof lease === 'string') return { status: lease }
    try {
      if (!lease.live() || !idle()) return { status: 'blocked' } as const
      const { source } = lease
      const active = source ? { id: source.character.id, revision: source.revision } : null
      const command = { operation, id, revision: active?.id === id ? active.revision : revision, active }
      const view = await lease.inspect()
      if (!lease.live() || !idle()) return { status: 'blocked' } as const
      if (!matches(view, command, lease) || !view.target.record) return { status: 'stale', view } as const
      const intent = freeze({ command, record: structuredClone(view.target.record) })
      const p: Pending = { lease, intent, phase: 'ready' }
      pending = p
      lease.onResume(async () => {
        if (p.phase === 'ready') await recheck(p, false)
      })
      return { status: 'ready', intent } as const
    } catch (cause) {
      return { status: 'unreadable', cause } as const
    } finally {
      if (pending?.lease !== lease) await lease.finish()
    }
  }

  function cancel(intent: Intent) {
    const p = pending
    if (!p || !p.lease.live() || p.intent !== intent || (p.phase === 'sent' || p.phase === 'retry')) return false
    void end(p)
    return true
  }

  async function observe(p: Pending, outcome: Outcome): Promise<Report> {
    const { lease, intent } = p
    const { status } = outcome
    const closed = { status, check: 'closed', retryable: false } as const
    if (!lease.live()) return closed
    p.phase = 'sent'
    try {
      const view = await lease.inspect(true)
      if (!lease.live()) return closed
      const check = classify(intent, lease.source, outcome, view)
      if (check === 'missing' || check === 'inconsistent') {
        p.phase = 'retry'
        return { status, check, retryable: true }
      }
      lease.install(view.active?.record ?? null)
      await end(p)
      return { status, check, retryable: false }
    } catch (cause) {
      if (!lease.live()) return closed
      p.phase = 'retry'
      return { status, check: 'unreadable', retryable: true, cause }
    }
  }

  // Al reanudar solo se puede renovar o invalidar la intención. La
  // autorización de escritura requiere una nueva lectura al confirmar.
  async function recheck(p: Pending, submit: boolean) {
    p.phase = 'checking'
    const { command, record } = p.intent
    try {
      const view = await p.lease.inspect()
      if (!p.lease.live() || !idle()) return { status: 'blocked' } as const
      if (!matches(view, command, p.lease) || !same(view.target.record, record))
        return { status: 'stale', view } as const
      p.phase = submit ? 'sending' : 'ready'
    } catch (cause) {
      return { status: 'unreadable', cause } as const
    } finally {
      if (p.phase === 'checking') await end(p)
    }
  }

  async function confirm(intent: Intent) {
    const p = pending
    if (!p || p.intent !== intent || p.phase !== 'ready' || !p.lease.live()) return { status: 'blocked' } as const
    const issue = await recheck(p, true)
    if (issue) return issue
    if (!idle() || !p.lease.live()) {
      await end(p)
      return { status: 'blocked' } as const
    }
    const { command } = intent
    p.phase = 'sent'
    let result: TrashResult
    try { result = await port.commit(command) }
    catch (cause) { result = { status: 'uncertain', cause } }
    if (result.status !== 'confirmed' && result.status !== 'uncertain') {
      // INVALID_STATE puede indicar selección distinta incluso cuando
      // el error identifica al objetivo. Comprobar el origen por separado.
      await end(p, result.status === 'rejected')
      return result
    }
    p.outcome = result
    if (result.status === 'confirmed' && command.active?.id === command.id) p.lease.install(null)
    return observe(p, result)
  }

  async function retryInspection(intent: Intent) {
    const p = pending
    if (!p || p.intent !== intent || p.phase !== 'retry' || !p.outcome || !p.lease.live())
      return { status: 'blocked' } as const
    return observe(p, p.outcome)
  }

  return { prepare, confirm, cancel, retryInspection }
}
