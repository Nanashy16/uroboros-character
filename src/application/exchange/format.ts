import type { CharacterRecordV1, CharacterRecord } from '../persistence/character-record'

export interface ExchangeV1 {
  format: 'uroboros'
  kind: 'character' | 'collection'
  formatVersion: 1
  exportedAt: string
  app: 'uroboros-character'
  appVersion?: string
  records: (CharacterRecordV1 & { deletedAt: null })[]
}

export type ExchangeV2 = Omit<ExchangeV1,'formatVersion' | 'records'> & {
  formatVersion: 2
  records: (CharacterRecord & { deletedAt: null })[]
}
export type Exchange = Omit<ExchangeV2,'formatVersion'> & { formatVersion: 1 | 2 }

export const limits = Object.freeze({
  character: 4 * 1024 ** 2, collection: 16 * 1024 ** 2,
  records: 1000, depth: 12, nodes: 2_500_000,
})

const errors = {
  4: ['structure', 'Archivo vacío', 'Elegir otro'],
  5: ['structure', 'Archivo demasiado grande', 'Usar copia individual'],
  6: ['structure', 'Codificación no compatible', 'Solicitar original'],
  7: ['structure', 'JSON dañado', 'Recuperar copia previa'],
  8: ['structure', 'Documento ambiguo', 'Elegir original'],
  9: ['compatibility', 'Tipo de copia no admitido', 'Elegir ficha o colección'],
  10: ['compatibility', 'Versión incompatible', 'Conservar original'],
  11: ['structure', 'Faltan datos o hay campos incompatibles', 'Mostrar ruta sin valor'],
  12: ['functional', 'Identidad inválida', 'Solicitar copia correcta'],
  13: ['functional', 'Objetos incompatibles', 'Revisar origen'],
  14: ['functional', 'Datos incoherentes', 'Usar otra versión'],
  15: ['structure', 'Estructura excesiva', 'Cancelar lectura'],
} as const

export class ExchangeError extends Error {
  readonly code: string
  readonly path: string
  readonly category: string
  readonly action: string

  constructor(id: keyof typeof errors, path: string) {
    const [category, message, action] = errors[id]
    super(message)
    this.name = 'ExchangeError'
    this.code = 'ER07-' + String(id).padStart(2, '0')
    this.category = category
    this.action = action
    this.path = path
  }
}

export function fail(id: keyof typeof errors, path = '$'): never {
  throw new ExchangeError(id, path)
}

// Solo para conversiones y ensamblado de datos planos con tamaños y profundidad
// acotados. No envolver validadores, reloj, comparaciones ni código del consumidor.
export function materialize<T>(recovery: boolean, convert: () => T, invalid?: 6 | 7): T {
  try { return convert() }
  catch (error) {
    if (recovery && error instanceof RangeError) fail(5)
    if (invalid !== undefined) fail(invalid)
    throw error
  }
}
