import type { CharacterRecord } from '../persistence/character-record'
import { ordered } from '../selection.ts'
import type { ExportIntent, ExportPort, Reference } from './port'
import { ExchangeError, limits, type ExchangeV1 } from './format.ts'
import { serialize } from './codec.ts'

const problems = {
  'ER07-03': ['No se pudo leer', 'Descargar localmente'],
  'ER07-05': ['Archivo demasiado grande', 'Usar copia individual'],
  'ER07-16': ['Hay cambios sin guardar', 'Reintentar guardado'],
  'ER07-17': ['La ficha ha cambiado', 'Actualizar vista'],
  'ER07-18': ['No se pudo verificar la copia', 'Conservar ficha y diagnosticar'],
  'ER07-19': ['Descarga no disponible', 'Cambiar navegador'],
  'ER07-20': ['Comprueba si se guardó el archivo', 'Repetir descarga'],
  BUSY: ['La sesión está ocupada', 'Terminar la operación pendiente'],
  CANCELLED: ['Preparación cancelada', 'Volver a preparar'],
  EMPTY: ['No hay personajes disponibles', 'Revisar el listado'],
  STORAGE: ['No se pudo leer el almacenamiento local', 'Comprobar el almacenamiento'],
  INVALID: ['Hay datos incompatibles', 'Revisar la ficha original'],
} as const

export class ExportError extends Error {
  readonly code: keyof typeof problems
  readonly action: string
  constructor(code: keyof typeof problems) {
    super(problems[code][0])
    this.name = 'ExportError'
    this.code = code
    this.action = problems[code][1]
  }
}

function stale(): never { throw new ExportError('ER07-17') }

// Copiar solo las precondiciones visibles antes de cualquier espera.
export function expectations(intent: ExportIntent, source?: CharacterRecord) {
  if (intent.kind !== 'character' && intent.kind !== 'collection') stale()
  const refs = intent.kind === 'character' ? [intent] : intent.expected
  if (!Array.isArray(refs)) stale()
  if (refs.length > limits.records) throw new ExportError('ER07-05')
  const revisions = new Map<string, number>()
  for (const ref of refs) {
    if (!ref) stale()
    const { id, revision } = ref
    if (typeof id !== 'string' || !id.trim() || !Number.isSafeInteger(revision) ||
        revision < 1 || revisions.has(id)) stale()
    revisions.set(id, revision)
  }
  if (source && (intent.kind === 'collection' || intent.id === source.character.id) &&
      revisions.get(source.character.id) !== source.revision) stale()
  return revisions
}

type Cut = Awaited<ReturnType<ExportPort['capture']>>

// Los registros planos ya validados pueden diferir en orden de claves.
// Comparar sin materializar dos cadenas ni perder el signo del cero.
function matches(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((value, i) => matches(value, b[i]))
  }
  if (Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.hasOwn(b, key) && matches(Reflect.get(a, key), Reflect.get(b, key)))
}

export function checkCut(cut: Cut, revisions: Map<string, number>, source?: CharacterRecord) {
  if (!matches(cut.active, source ?? null)) stale()
  // Solo el guardado de esta sesión puede avanzar la referencia de origen.
  if (source && revisions.has(source.character.id)) revisions.set(source.character.id, source.revision)
  if (cut.records.length !== revisions.size) stale()
  if (!cut.records.length) throw new ExportError('EMPTY')
  for (const row of cut.records) {
    const id = row.character.id
    if (row.deletedAt !== null || revisions.get(id) !== row.revision || !revisions.delete(id)) stale()
    if (id === source?.character.id && row !== cut.active &&
        !matches(row, source)) stale()
  }
  return ordered(cut.records, source?.character.id) as ExchangeV1['records']
}

const verified = new WeakSet<object>()

export function isVerified(value: VerifiedExport) { return verified.has(value) }

// Los bytes verificados permanecen privados. Cada lector obtiene su propia copia.
function verify(kind: ExchangeV1['kind'], records: ExchangeV1['records'], clock: () => Date, lifetime: AbortSignal) {
  const exportedAt = clock().toISOString()
  const bytes = serialize({
    format: 'uroboros', app: 'uroboros-character', formatVersion: 1, kind, exportedAt, records,
  })
  const copy = Object.freeze({
    status: 'verified' as const, lifetime, exportedAt, kind, size: bytes.length,
    references: Object.freeze(records.map(({ character, revision }): Reference =>
      Object.freeze({ id: character.id, revision }))),
    bytes: () => bytes.slice(),
  })
  verified.add(copy)
  return copy
}

export type VerifiedExport = ReturnType<typeof verify>

export function verifySnapshot(kind: ExchangeV1['kind'], records: ExchangeV1['records'], clock: () => Date,
  lifetime: AbortSignal, purpose: 'export' | 'recovery' = 'export') {
  try { return verify(kind, records, clock, lifetime) }
  catch (error) {
    // El rescate distingue la falta de memoria de un documento inválido.
    if (purpose === 'recovery' && error instanceof RangeError) throw error
    if (error instanceof ExchangeError && ['ER07-05', 'ER07-15'].includes(error.code))
      throw new ExportError('ER07-05')
    throw new ExportError('ER07-18')
  }
}

// Corte de solo lectura cancelable incluso si la respuesta del adaptador se retrasa.
export async function captureUntilCancelled(port: ExportPort, target: string | null, signal: AbortSignal) {
  if (signal.aborted) throw new ExportError('CANCELLED')
  return new Promise<Cut>((resolve, reject) => {
    const cancel = () => reject(new ExportError('CANCELLED'))
    signal.addEventListener('abort', cancel, { once: true })
    port.capture(target, signal).then(resolve, reject).finally(() =>
      signal.removeEventListener('abort', cancel))
  })
}
