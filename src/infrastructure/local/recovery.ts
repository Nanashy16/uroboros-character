import type { Outcome, Proof, Refusal, SelectionPort } from '../../application/recovery/selection'
import { stop, type Capture, type RescuePort } from '../../application/recovery/rescue.ts'
import { productionKey } from '../../application/creation/coordinator.ts'
import { openScopedDraft } from '../../application/creation/temporary.ts'
import type { Inspection, Inventory, RecoveryPort, RowState } from '../../application/recovery/inspect'
import { CHARACTER_SCHEMA_VERSION } from '../../application/persistence/character-record.ts'
import { validateCharacterRecord } from '../../application/persistence/validation/validate-record.ts'
import { compatibleSchema, OpeningError, run } from './indexeddb.ts'

const validId = (id: unknown): id is string => typeof id === 'string' && !!id.trim()
class BudgetExceeded extends Error {}

function failure(error: unknown): Inspection {
  const cause = (error as { cause?: unknown })?.cause
  if (cause instanceof OpeningError) {
    const reason = cause.reason
    if (reason === 'missing') return { status: 'incomplete', reason }
    if (reason === 'legacy') return { status: 'incompatible', reason }
    return { status: 'blocked', reason }
  }
  if (cause instanceof DOMException) {
    if (cause.name === 'VersionError') return { status: 'incompatible', reason: 'newer' }
    if (cause.name === 'NotFoundError') return { status: 'incompatible', reason: 'structure' }
  }
  return { status: 'incomplete', reason: cause instanceof BudgetExceeded ? 'budget' : 'read' }
}

export function rescueGuard(busy: () => boolean) {
  return () => {
    const draft = openScopedDraft(() => window.sessionStorage, productionKey).recovery
    if (draft.kind === 'ready' && draft.attempt.uncertain) return 'uncertain'
    if (draft.kind !== 'absent' && draft.kind !== 'ready') return 'unknown'
    return draft.kind === 'ready' || busy() ? 'open' : 'idle'
  }
}

interface Probe {
  entries: Proof['entries']
  write?: { expected: Proof, check(): void }
  proof?: Proof
  refused?: Refusal
  attempted?: boolean
  deleted?: boolean
  aborted?: boolean
}

// Los cursores recorren claves en orden. Solo comparar revisiones tras
// verificar que las identidades y el estado de cada ficha se mantienen.
function difference(before: Proof, after: Proof): Refusal['change'] {
  if (before.reason !== after.reason) return 'reason'
  if (before.firstInstall !== after.firstInstall) return 'configuration'
  if (before.retired.length !== after.retired.length ||
      before.retired.some((id, i) => id !== after.retired[i])) return 'retirements'
  if (before.entries.length !== after.entries.length) return 'records'
  let newer = false
  for (const [i, row] of after.entries.entries()) {
    const old = before.entries[i]
    if (row.id !== old.id || row.trash !== old.trash) return 'records'
    if (row.revision < old.revision) return 'older'
    if (row.revision > old.revision) newer = true
    else if (row.literal !== old.literal) return 'content'
  }
  return newer ? 'newer' : undefined
}

function refusal(view: Inspection, id?: string): Refusal {
  const blocked: Refusal = { status: 'blocked', inspection: view }
  if (view.status === 'complete') {
    if (view.selection === 'none') blocked.code = 'ER08-004'
    if (view.selection === 'invalid' && id === undefined) blocked.code = 'ER08-038'
  }
  return blocked
}

export function localRecovery(name = 'uroboros-character'): RecoveryPort & RescuePort & SelectionPort {
  function inspect({ target, signal, found, probe }: {
    target?: string, signal?: AbortSignal, found?: Partial<Capture>, probe?: Probe
  } = {}) {
    return run<Inspection>(name, ['characters', 'settings'], probe?.write ? 'readwrite' : 'readonly', s => {
      signal?.throwIfAborted()
      const characters = s.store('characters')
      const settings = s.store('settings')
      if (probe?.write) {
        // Registrar el aborto antes de que onabort de run rechace la promesa.
        settings.transaction.db.addEventListener('abort', () => { probe.aborted = true }, true)
        probe.write.check()
      }
      if (!compatibleSchema(characters, settings))
        return s.finish({ status: 'incompatible', reason: 'structure' })

      const result: Inventory = {
        status: 'complete', available: [], configurationErrors: 0,
        counts: { available: 0, trash: 0, retired: 0, invalid: 0, future: 0, conflict: 0 },
        firstInstall: 'absent', selection: 'none',
      }
      const rows = new Map<string, { state: RowState, revision?: number }>()
      let active: string | undefined
      // Presupuesto del resumen, independiente del formato de intercambio.
      let remaining = 4_000_000
      let total = 0
      function scan(store: IDBObjectStore, visit: (key: IDBValidKey, value: unknown) => void, end: () => void) {
        s.read(store.openCursor(), cursor => {
          signal?.throwIfAborted()
          if (!cursor) return end()
          const key = cursor.primaryKey
          const value = cursor.value
          const id = Array.isArray(key) ? key[1] : key
          if (typeof id === 'string') remaining -= id.length
          if (++total > 50_000 || remaining < 0) throw new BudgetExceeded()
          visit(key, value)
          cursor.continue()
        })
      }

      function character(key: IDBValidKey, value: unknown) {
        if (!validId(key)) { result.counts.invalid++; return }
        const parsed = validateCharacterRecord(value)
        if (parsed.valid === false || parsed.value.character.id !== key) {
          const version = (value as { schemaVersion?: unknown })?.schemaVersion
          const future = typeof version === 'number' && Number.isSafeInteger(version) && version > CHARACTER_SCHEMA_VERSION
          rows.set(key, { state: future ? 'future' : 'invalid' })
          return
        }
        if (found && key === target) found.record = parsed.value
        const { deletedAt, revision } = parsed.value
        if (probe) {
          const literal = JSON.stringify(value, (_, v) => Object.is(v, -0) ? { negativeZero: true } : v)
          remaining -= literal.length
          if (remaining < 0) throw new BudgetExceeded()
          probe.entries.push({ id: key, revision, trash: deletedAt !== null, literal })
        }
        rows.set(key, { state: deletedAt === null ? 'available' : 'trash', revision })
      }

      function setting(key: IDBValidKey, value: unknown) {
        if (key === 'activeCharacterId') {
          if (validId(value)) {
            if (value.length > remaining) throw new BudgetExceeded()
            active = value
            if (found) found.selected = value
          } else {
            result.selection = 'invalid'
            result.configurationErrors++
          }
        } else if (key === 'firstInstall') {
          result.firstInstall = value === 'pending' || value === 'done' ? value : 'invalid'
        } else if (Array.isArray(key) && key[0] === 'retiredCharacterId') {
          const id = key[1]
          if (!validId(id)) { result.counts.conflict++; return }
          const valid = key.length === 2 && value === true && !rows.has(id)
          rows.set(id, { state: valid ? 'retired' : 'conflict' })
        } else result.configurationErrors++
      }

      scan(characters, character, () => scan(settings, setting, () => {
        if (result.firstInstall === 'pending' && total !== 1) result.firstInstall = 'invalid'
        if (result.firstInstall === 'invalid') result.configurationErrors++
        if (active !== undefined) result.selection = rows.get(active)?.state ?? 'missing'
        for (const [id, row] of rows) {
          result.counts[row.state]++
          if (row.state === 'available') result.available.push({ id, revision: row.revision! })
        }
        if (!probe) return s.finish(result)
        const { selection, counts } = result
        const write = probe.write
        const reject = (block: Refusal) => {
          probe.refused = block
          if (write) throw new Error('Diagnóstico cambiado')
          s.finish(result)
        }
        if (!active || result.configurationErrors || counts.invalid || counts.future || counts.conflict)
          return reject(refusal(result, active))
        if (write && active !== write.expected.id)
          return reject({ status: 'blocked', code: 'ER08-020', inspection: result })
        if (selection !== 'trash' && selection !== 'missing' && selection !== 'retired')
          return reject(refusal(result, active))

        const retired: string[] = []
        for (const [id, row] of rows) if (row.state === 'retired') retired.push(id)
        probe.proof = { id: active, reason: selection, entries: probe.entries, retired, firstInstall: result.firstInstall }
        if (!write) return s.finish(result)
        const change = difference(write.expected, probe.proof)
        if (change) return reject({ status: 'blocked', change, inspection: result,
          code: change === 'newer' ? 'ER08-019' : undefined })

        write.check()
        probe.attempted = true
        s.read(settings.delete('activeCharacterId'), () => {
          probe.deleted = true
          write.check()
          s.finish(result)
        })
      }))
    }, 'existing', signal)
  }
  async function clearOrphan(expected: Proof, check: () => void, signal: AbortSignal): Promise<Outcome> {
    const probe: Probe = { entries: [], write: { expected, check } }
    try {
      const view = await inspect({ probe, signal })
      return probe.deleted ? { status: 'confirmed' } : refusal(view)
    } catch (error) {
      if (probe.refused) return probe.refused
      if (!probe.attempted) return refusal(failure(error))
      if (!probe.aborted) return { status: 'uncertain', code: 'ER08-017' }
      const cause = (error as { cause?: DOMException })?.cause
      return { status: 'aborted', code: cause?.name === 'QuotaExceededError' ? 'ER08-013'
        : probe.deleted ? 'ER08-014' : 'ER08-012' }
    }
  }
  return {
    inspect: (signal?: AbortSignal) => inspect({ signal }).catch(failure),
    clearOrphan,
    async diagnose(signal) {
      const probe: Probe = { entries: [] }
      const view = await inspect({ signal, probe }).catch(failure)
      return probe.proof && view.status === 'complete' ? probe.proof : probe.refused ?? refusal(view)
    },
    async captureAvailable(id, signal) {
      const found: Partial<Capture> = {}
      const view = await inspect({ target: id, signal, found }).catch(failure)
      signal.throwIfAborted()
      if (view.status === 'incomplete' && view.reason === 'budget') stop('036')
      if (view.status !== 'complete') stop('008')
      // Un enlace literal roto se distingue de una selección ilegible.
      if (view.selection === 'invalid' && found.selected === undefined) stop('008')
      if (!found.record || !view.available.some(row => row.id === id)) stop('035')
      return { record: found.record, selected: found.selected, selection: view.selection }
    },
  }
}
