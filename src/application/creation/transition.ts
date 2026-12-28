import type { Character } from '../../domain/uroboros/character'
import type { CharacterRecord } from '../persistence/character-record'
import type { RepositoryError } from '../persistence/repository-errors'
import type { DraftIssue } from './build'

export type CreationOrigin =
  | { kind: 'selected'; id: string; revision: number }
  | { kind: 'first' | 'empty' }
  | { kind: 'orphan'; id: string }

export interface CreationPort {
  // Solo un aborto conocido se devuelve como error. Perder la respuesta es distinto.
  commit(origin: CreationOrigin, character: Character): Promise<CharacterRecord | RepositoryError>
  inspect(id: string): Promise<{ record: CharacterRecord | null; active: string | null; retired: boolean }>
}

export type CreationResult =
  | { status: 'blocked' | 'drain' | 'closed' | 'created'; id: string }
  | { status: 'invalid'; id: string; issues: DraftIssue[] }
  | { status: 'aborted'; id: string; error: RepositoryError }
  | { status: 'uncertain'; id: string; matchingSelection: boolean | null }
