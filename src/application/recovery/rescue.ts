import { equivalent, type Reference, type ExportIntent } from '../exchange/port.ts'
import { ExportError, verifySnapshot } from '../exchange/export.ts'
import type { CharacterRecord } from '../persistence/character-record'
import type { Selection } from './inspect'

export interface Capture {
  record: CharacterRecord
  selected?: string
  selection: Selection
}
export interface RescuePort {
  captureAvailable(id: string, signal: AbortSignal): Promise<Capture>
}

const reasons = {
  '008': 'Hay fichas que no se pueden leer',
  '018': 'Hay cambios sin guardar',
  '021': 'No podemos abrir el borrador',
  '022': 'Comprueba primero la creación',
  '029': 'Este archivo no se puede importar',
  '035': 'La ficha ha cambiado',
  '036': 'No podemos preparar este archivo',
  '039': 'Vuelve a preparar la descarga',
}
export function stop(reason: keyof typeof reasons): never {
  throw Object.assign(new Error(reasons[reason]), { code: 'ER08-' + reason })
}

type Read = (id: string, signal: AbortSignal) => Promise<Capture>

// Una sola vista por consumidor. La referencia pública nunca contiene el registro.
export function createRescue(read: Read, lifetime: AbortSignal) {
  let pending: AbortController | undefined
  let preview: { cut: Capture, intent: ExportIntent } | undefined
  function cancel() {
    preview = undefined
    pending?.abort()
    pending = undefined
  }
  async function capture({id, revision}: Reference, signal: AbortSignal) {
    const cut = await read(id, signal)
    signal.throwIfAborted()
    const { record } = cut
    if (record.character.id !== id || record.revision !== revision || record.deletedAt !== null)
      stop('035')
    try {
      const file = verifySnapshot('character', [record as CharacterRecord & { deletedAt: null }], () => new Date(), signal, 'recovery')
      return { cut, file }
    } catch (error) {
      if (error instanceof RangeError || error instanceof ExportError && error.code === 'ER07-05') stop('036')
      stop('029')
    }
  }
  function begin(signal?: AbortSignal) {
    cancel()
    if (lifetime.aborted) stop('039')
    pending = new AbortController()
    return AbortSignal.any([pending.signal, lifetime, ...(signal ? [signal] : [])])
  }
  return {
    cancel,
    async preview(ref: Reference, signal?: AbortSignal) {
      const current = begin(signal)
      const { cut } = await capture(ref, current)
      current.throwIfAborted()
      current.addEventListener('abort', () => { preview = undefined }, { once: true })
      const { character, revision } = cut.record
      const intent = Object.freeze({ kind: 'character' as const, id: character.id, revision,
        name: character.identity.name,
        zeroQuantity: character.inventory.filter(i => i.quantity === 0 && i.equippedQuantity === 0).length })
      preview = { cut, intent }
      return intent
    },
    async prepare(intent: ExportIntent, signal?: AbortSignal) {
      const expected = preview
      const current = begin(signal)
      if (!expected || expected.intent !== intent || intent.kind !== 'character') stop('035')
      const { cut, file } = await capture(intent, current)
      current.throwIfAborted()
      if (!equivalent(expected.cut, cut)) stop('035')
      return file
    },
  }
}
