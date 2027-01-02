import { isV2, type Character, type CharacterV1, type CharacterV2 } from '../../domain/uroboros/character.ts'

export const CHARACTER_SCHEMA_VERSION = 2 as const

export interface CharacterRecord {
  schemaVersion: 1 | 2
  character: Character
  createdAt: string
  updatedAt: string
  revision: number
  deletedAt: string | null
}

export type CharacterRecordV1 = CharacterRecord & { schemaVersion: 1, character: CharacterV1 }
export type CharacterRecordV2 = CharacterRecord & { schemaVersion: 2, character: CharacterV2 }
export const schemaOf = (character: Character) => isV2(character) ? 2 : 1
