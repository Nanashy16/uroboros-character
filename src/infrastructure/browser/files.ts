import { ExportError, isVerified, type VerifiedExport } from '../../application/exchange/export.ts'
import { limits } from '../../application/exchange/format.ts'
import type { ExportIntent } from '../../application/exchange/port'

// Solo lectura de bytes. Selección de archivo y recuperación se integrarán aparte.
export async function readBytes(file: Blob) {
  try {
    if (file.size > limits.collection) throw new ExportError('ER07-05')
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes.length !== file.size) throw new ExportError('ER07-03')
    return bytes
  } catch (error) {
    if (error instanceof ExportError) throw error
    throw new ExportError('ER07-03')
  }
}

function baseName(copy: VerifiedExport) {
  const type = copy.kind === 'character' ? 'Personaje' : 'Coleccion'
  const stamp = copy.exportedAt.slice(0, 19).replace('T', '_').replaceAll(':', '')
  return 'UROBOROS_' + type + '_' + stamp + 'Z_v1'
}

type Prepare = (intent: ExportIntent, signal: AbortSignal) => Promise<VerifiedExport>
const gestures = new WeakSet<Event>()

// Una instancia por consumidor. Invalidar al cambiar de objetivo o desmontar.
// Ninguna preparación dispara una descarga. El gesto posterior es síncrono.
export function createDownloads(prepare: Prepare) {
  let pending: AbortController | undefined
  let release: (() => void) | undefined
  let count = 0

  function clear() {
    pending?.abort()
    pending = undefined
    release?.()
    release = undefined
  }

  async function replace(intent: ExportIntent) {
    clear()
    const attempt = new AbortController()
    pending = attempt
    const copy = await prepare(intent, attempt.signal)
    if (pending !== attempt) throw new ExportError('CANCELLED')
    if (!isVerified(copy)) throw new ExportError('ER07-18')
    const { lifetime } = copy
    if (lifetime.aborted) throw new ExportError('CANCELLED')
    const base = baseName(copy)
    let url: string
    try {
      if (!('download' in document.createElement('a')) || typeof URL.revokeObjectURL !== 'function')
        throw new ExportError('ER07-19')
      url = URL.createObjectURL(new Blob([copy.bytes()], { type: 'application/json' }))
    } catch { throw new ExportError('ER07-19') }

    let requested = false
    lifetime.addEventListener('abort', clear, { once: true })
    release = () => {
      lifetime.removeEventListener('abort', clear)
      // No revocar durante el clic. Dar tiempo al navegador para consumir la URL.
      const revoke = () => URL.revokeObjectURL(url)
      if (requested) setTimeout(revoke, 60_000)
      else revoke()
    }

    function request(event: MouseEvent, repeat = false) {
      if (pending !== attempt) throw new ExportError('CANCELLED')
      if (!(event instanceof MouseEvent) || !event.isTrusted || event.type !== 'click' ||
          !event.currentTarget || event.detail > 1 || gestures.has(event) || repeat !== requested ||
          (navigator.userActivation && !navigator.userActivation.isActive)) {
        throw new ExportError('BUSY')
      }
      gestures.add(event)
      const name = base + (count ? '_' + count : '') + '.json'
      const link = document.createElement('a')
      link.download = name
      link.href = url
      requested = true
      count++
      try {
        document.body.append(link)
        link.click()
      } catch {
        throw new ExportError('ER07-20')
      } finally { link.remove() }
      return { status: 'requested' as const, name, confirmed: false as const,
        notice: new ExportError('ER07-20') }
    }
    return Object.freeze({ status: 'prepared' as const, size: copy.size, kind: copy.kind,
      exportedAt: copy.exportedAt, references: copy.references, request })
  }

  return { replace, clear }
}
