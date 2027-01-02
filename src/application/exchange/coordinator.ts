import { createCharacterId } from '../creation/draft.ts'
import type { CharacterRecord } from '../persistence/character-record'
import { deserialize } from './codec.ts'
import { fail, limits } from './format.ts'
import { equivalent, ImportError, type ImportPort, type ImportView } from './port.ts'

type Context = { signal: AbortSignal; active: CharacterRecord | null }
type Reserve = <T>(context: Context, send: () => Promise<T>) => Promise<T>
type Attempt = { expected: CharacterRecord; active: CharacterRecord | null; status: 'confirmed' | 'uncertain' }

// Una instancia estable por sesión. La UI recibe copias y una capacidad de un solo uso.
export function createImporter(port: ImportPort, context: () => Context, reserve: Reserve,
  generate?: () => string, clock = () => new Date()) {
  let version = 0
  let busy = false
  let sent = false
  let attempt: Attempt | undefined
  let checking = false
  let file: ReturnType<typeof deserialize> | undefined
  let intent: { token: symbol; source: CharacterRecord; view: ImportView; origin: Context } | undefined

  function cancel() {
    if (sent) return false
    version++
    intent = file = undefined
    return true
  }

  function available() {
    if (busy || checking || attempt?.status === 'uncertain') throw new ImportError(21)
  }

  async function open(input: Uint8Array | (() => Promise<Uint8Array>)) {
    available()
    cancel()
    const ticket = version
    const bytes = typeof input === 'function' ? await input() : input
    if (ticket !== version) throw new ImportError(22)
    if (!(bytes instanceof Uint8Array)) fail(6)
    if (bytes.byteLength > limits.collection) fail(5)
    // El documento privado procede de una sola copia. Nunca se relee el archivo.
    file = deserialize(new Uint8Array(bytes))
    const { kind, exportedAt, records } = file.document
    return { kind, exportedAt, notices: structuredClone(file.notices),
      choices: records.map(({ character, revision, updatedAt }) =>
        ({ id: character.id, name: character.identity.name, revision, updatedAt })) }
  }

  async function preview(index: number) {
    available()
    intent = undefined
    const ticket = ++version
    const source = file?.document.records[index]
    if (!file || !Number.isInteger(index) || !source) throw new ImportError(22)
    const origin = context()
    const view = await port.inspect(structuredClone(source))
    if (ticket !== version) throw new ImportError(22)
    if (origin.signal.aborted || !equivalent(origin.active, view.active) ||
        !equivalent(origin.active, context().active)) throw new ImportError(23)
    const token = Symbol()
    intent = { token, source, view: structuredClone(view), origin }
    const match = view.matches.find(row => row.id === source.character.id)
    return { token, index, source: structuredClone(source), view: structuredClone(view),
      notices: structuredClone(file.notices),
      revisionDifference: match ? Math.sign(source.revision - match.revision) : null,
      emptyItems: source.character.inventory.some(row => row.quantity === 0 && row.equippedQuantity === 0),
      effect: 'Se añadirá una ficha independiente. Tu selección no cambiará.' }
  }

  async function confirm(token: symbol) {
    available()
    if (!intent || intent.token !== token) throw new ImportError(22)
    const { origin, source, view } = intent
    const ticket = version
    intent = undefined
    // Solo una confirmación válida releva el resultado anterior. available()
    // protege el seguimiento incierto hasta su resolución explícita.
    attempt = undefined
    busy = true
    try {
      return await reserve(origin, async () => {
        if (ticket !== version) return { status: 'cancelled' } as const
        let id: string
        try { id = createCharacterId(generate) } catch { throw new ImportError(24) }
        if (typeof id !== 'string' || !id.trim()) throw new ImportError(24)
        if (id === source.character.id) throw new ImportError(25)
        const now = clock().toISOString()
        const expected: CharacterRecord = { schemaVersion: source.schemaVersion, revision: 1, deletedAt: null,
          createdAt: now, updatedAt: now, character: { ...structuredClone(source.character), id } }
        sent = true
        try {
          await port.insert(structuredClone(source), structuredClone(view), structuredClone(expected))
        } catch (error) {
          if (error instanceof ImportError && error.code !== 'ER07-29') throw error
          attempt = { expected, active: origin.active, status: 'uncertain' }
          return { status: 'uncertain', id, error: new ImportError(29) } as const
        }
        attempt = { expected, active: origin.active, status: 'confirmed' }
        return { status: 'confirmed', id } as const
      })
    } finally { busy = sent = false }
  }

  async function check() {
    if (!attempt || busy || checking) throw new ImportError(21)
    checking = true
    const { expected, active, status } = attempt
    const id = expected.character.id
    try {
      const row = await port.check(id)
      const observation = row.retired ? 'retired' : !row.record ? 'missing' : row.record.deletedAt ?
        'trash' : equivalent(row.record, expected) ? 'matching' : 'different'
      return { status, id, observation, selectionChanged: !equivalent(active, row.active),
        error: status === 'uncertain' || observation !== 'matching' ? new ImportError(31) : undefined }
    } catch {
      return { status, id, observation: 'unreadable', error: new ImportError(30) }
    } finally { checking = false }
  }

  return { open, preview, confirm, check, cancel,
    result: () => attempt && ({ status: attempt.status, id: attempt.expected.character.id }),
    acknowledgeUncertainty() {
      if (checking || busy || attempt?.status !== 'uncertain') return false
      cancel()
      attempt = undefined
      return true
    },
  }
}
