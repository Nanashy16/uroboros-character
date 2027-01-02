import type { Character, CharacterV1, CharacterV2 } from '../../domain/uroboros/character.ts'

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
// Determinar la versión antes de validar sin ejecutar accesores del candidato.
export function schemaOf(character: Character): 1 | 2 {
  const equipment = character && Object.getOwnPropertyDescriptor(character,'equipment')?.value
  return equipment && Object.hasOwn(equipment,'assignments') ? 2 : 1
}
