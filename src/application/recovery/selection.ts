import type { Inspection, Inventory, RecoveryPort } from './inspect'

export type Proof = {
  id: string
  reason: 'trash' | 'missing' | 'retired'
  firstInstall: Inventory['firstInstall']
  retired: string[]
  entries: { id: string, revision: number, trash: boolean, literal: string }[]
}
type Intent = Readonly<Pick<Proof, 'id' | 'reason'> & { generation: number }>
type Change = 'reason' | 'configuration' | 'retirements' | 'records' | 'content' | 'older' | 'newer'
export type Refusal = { change?: Change, status: 'blocked', inspection?: Inspection, code?: string }
export type Outcome = Refusal | { status: 'confirmed', code?: 'ER08-032' }
  | { status: 'aborted', code: 'ER08-012' | 'ER08-013' | 'ER08-014' }
  | { status: 'uncertain', code: 'ER08-017', observed?: Inspection }

export interface SelectionPort extends RecoveryPort {
  diagnose(signal: AbortSignal): Promise<Proof | Refusal>
  inspect(signal?: AbortSignal): Promise<Inspection>
  clearOrphan(expected: Proof, check: () => void, signal: AbortSignal): Promise<Outcome>
}

const busy: Refusal = { status: 'blocked', code: 'ER08-040' }
type Reserve = () => { check(id?: string): void, release(): void, adoptEmpty(): void }

// Una respuesta perdida no debe retener la sesión ni permitir un envío tardío.
async function bounded<T>(start: (signal: AbortSignal) => Promise<T>, controller = new AbortController()) {
  const { signal } = controller
  const timer = setTimeout(() => controller.abort(), 30_000)
  let cancel: () => void = () => {}
  try {
    const stopped = new Promise<never>((_, reject) => {
      cancel = () => reject(signal.reason)
      signal.addEventListener('abort', cancel, { once: true })
    })
    signal.throwIfAborted()
    return await Promise.race([start(signal), stopped])
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', cancel)
  }
}

export function selectionManager(port: SelectionPort, generation: number, lifetime: AbortSignal,
  reserve: Reserve) {
  let pending: AbortController | undefined
  let preview: { intent: Intent, proof: Proof } | undefined
  let submitting = false

  function cancel() {
    preview = undefined
    pending?.abort()
  }
  lifetime.addEventListener('abort', cancel, { once: true })

  async function prepare(): Promise<Intent | Refusal> {
    if (submitting || pending || lifetime.aborted) return busy
    preview = undefined
    const controller = pending = new AbortController()
    let lease
    try {
      lease = reserve()
      lease.check()
      const proof = await bounded(signal => port.diagnose(signal), controller)
      controller.signal.throwIfAborted()
      if ('status' in proof) return proof
      lease.check(proof.id)
      const intent = Object.freeze({ id: proof.id, reason: proof.reason, generation })
      preview = { intent, proof }
      return intent
    } catch { return busy }
    finally {
      pending = undefined
      lease?.release()
    }
  }

  async function confirm(intent: Intent, refresh?: () => Promise<void>): Promise<Outcome> {
    if (submitting || !preview || preview.intent !== intent || lifetime.aborted) return busy
    const { proof } = preview
    preview = undefined
    submitting = true
    let lease
    try {
      const current = lease = reserve()
      current.check(proof.id)
      let result: Outcome
      try {
        result = await bounded(signal => port.clearOrphan(proof, () => {
          signal.throwIfAborted()
          current.check(proof.id)
        }, signal))
      } catch {
        result = { status: 'uncertain', code: 'ER08-017' }
      }
      if (result.status === 'uncertain') {
        try { result.observed = await bounded(signal => port.inspect(signal)) } catch { /* sin lectura fiable */ }
      }
      if (result.status === 'confirmed') {
        try {
          current.check(proof.id)
          current.adoptEmpty()
          if (refresh) await bounded(refresh)
        } catch { return { status: 'confirmed', code: 'ER08-032' } }
      }
      return result
    } catch { return busy }
    finally {
      submitting = false
      lease?.release()
    }
  }
  return { prepare, confirm, cancel }
}
