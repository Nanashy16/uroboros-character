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
