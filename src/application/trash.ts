import type { CharacterRecord } from './persistence/character-record'
import type { RepositoryError } from './persistence/repository-errors'

type Reference = { id: string; revision: number }

// La operación determina el único estado de partida admisible.
export type TrashCommand = Reference & {
  operation: 'move' | 'restore' | 'delete'
  active: Reference | null
}

export type TrashTarget =
  | { state: 'available' | 'trash'; record: CharacterRecord }
  | { state: 'missing' | 'retired' | 'invalid-mark' | 'collision'; record: null }

export interface TrashSnapshot {
  target: TrashTarget
  active: null | { id: string; record: CharacterRecord | null } // null en record indica origen inválido
}

export type TrashResult =
  | { status: 'confirmed'; command: TrashCommand; record: CharacterRecord | null; selected: string | null }
  | { status: 'rejected' | 'aborted'; error: RepositoryError }
  | { status: 'uncertain'; cause: unknown }

export interface TrashPort {
  commit(command: TrashCommand): Promise<TrashResult>
  // Una lectura fallida rechaza por separado, sin reclasificar una confirmación.
  inspect(id: string): Promise<TrashSnapshot>
}
