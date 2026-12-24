import type { Character } from '../../domain/uroboros/character'
import type { CharacterRecord } from './character-record'

/**
 * Clave única: character.id, incluso en papelera. Las escrituras comprueban
 * la revisión y actualizan datos y metadatos de forma atómica. Cada cambio
 * conserva createdAt, actualiza updatedAt UTC e incrementa la revisión.
 * Los rechazos se describen en RepositoryError.
 */
export interface CharacterRepository {
  /** 'active' por defecto: todos los disponibles, no solo el seleccionado. */
  list(scope?: 'active' | 'trash'): Promise<CharacterRecord[]>
  /** Incluye papelera. Devuelve null si el identificador no existe. */
  getById(id: string): Promise<CharacterRecord | null>
  /** null crea en revisión 1. Una revisión coincidente actualiza solo disponibles. */
  save(character: Character, expectedRevision: number | null): Promise<CharacterRecord>
  /** Marca deletedAt y limpia la selección si corresponde en la misma operación. */
  moveToTrash(id: string, expectedRevision: number): Promise<CharacterRecord>
  /** Solo desde papelera. Conserva el ID, limpia deletedAt y no cambia la selección. */
  restore(id: string, expectedRevision: number): Promise<CharacterRecord>
  /** Solo desde papelera y con revisión coincidente. */
  deletePermanently(id: string, expectedRevision: number): Promise<void>
  getActiveCharacterId(): Promise<string | null>
  /** Solo admite un personaje disponible o null para quitar la selección. */
  setActiveCharacterId(id: string | null): Promise<void>
}
