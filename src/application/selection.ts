import type { CharacterRecord } from './persistence/character-record'

const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0

export function ordered(records: CharacterRecord[], active?: string) {
  return records.filter(r => r.deletedAt === null).sort((a, b) =>
    Number(b.character.id === active) - Number(a.character.id === active) ||
    Date.parse(b.updatedAt) - Date.parse(a.updatedAt) ||
    compare(a.character.identity.name, b.character.identity.name) ||
    compare(a.character.id, b.character.id))
}
