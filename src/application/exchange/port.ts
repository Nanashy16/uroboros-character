import type { CharacterRecord } from '../persistence/character-record'

export type Reference = Readonly<{ id: string; revision: number }>
export type ExportIntent =
  | ({ kind: 'character' } & Reference)
  | { kind: 'collection'; expected: readonly Reference[] }

// El adaptador devuelve valores aislados del mismo corte, tras complete.
// null como objetivo solicita todos los disponibles, nunca una selección implícita.
export interface ExportPort {
  capture(target: string | null, signal: AbortSignal): Promise<{
    active: CharacterRecord | null
    records: CharacterRecord[]
  }>
}

export type ImportView = {
  active: CharacterRecord | null
  original: 'missing' | 'selected' | 'available' | 'trash' | 'retired'
  matches: (Reference & { name: string; updatedAt: string; deletedAt: string | null })[]
}

export interface ImportPort {
  inspect(source: CharacterRecord): Promise<ImportView>
  insert(source: CharacterRecord, view: ImportView, expected: CharacterRecord): Promise<void>
  check(id: string): Promise<{
    active: CharacterRecord | null
    record: CharacterRecord | null
    retired: boolean
  }>
}

const failures = {
  21: ['Termina la operación pendiente', 'Resolver intento'],
  22: ['Han cambiado las coincidencias', 'Renovar consentimiento'],
  23: ['La selección ha cambiado', 'Actualizar sin forzar selección'],
  24: ['No se pudo generar un ID seguro', 'Usar entorno compatible'],
  25: ['ID no disponible', 'Preparar otra copia'],
  26: ['No hay espacio suficiente', 'Revisar espacio sin borrar fichas'],
  27: ['No se añadió la copia', 'Volver a preparar'],
  28: ['Estado local incoherente', 'Detener y diagnosticar'],
  29: ['Resultado desconocido', 'Consultar ID previsto'],
  30: ['No se pudo comprobar', 'Repetir solo consulta'],
  31: ['No se puede atribuir el resultado', 'Revisar lista y papelera'],
} as const

export class ImportError extends Error {
  readonly code: string
  readonly action: string
  constructor(id: keyof typeof failures) {
    super(failures[id][0])
    this.code = 'ER07-' + id
    this.action = failures[id][1]
  }
}

export function equivalent(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false
  return Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => Object.hasOwn(b, k) && equivalent(Reflect.get(a, k), Reflect.get(b, k)))
}
