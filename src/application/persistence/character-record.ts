import type { Character } from '../../domain/uroboros/character'

export const CHARACTER_SCHEMA_VERSION = 1 as const

export interface CharacterRecordV1 {
  schemaVersion: typeof CHARACTER_SCHEMA_VERSION
  character: Character
  createdAt: string
  updatedAt: string
  revision: number
  deletedAt: string | null
}

export type CharacterRecord = CharacterRecordV1
