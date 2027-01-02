import type { CharacterV1 as Character } from '../../domain/uroboros/character'
import type { CharacterAbility } from '../../domain/uroboros/abilities'

// El editor puede conservar texto numérico aún sin interpretar.
type Editable<T> = T extends number ? number | string | null
  : T extends string ? string | null
  : { [K in keyof T]: Editable<T[K]> }

export type CharacterDraft = Editable<Omit<Character, 'id' | 'combat' | 'resources'>> & {
  mode: 'new' | 'transcription'
  combat: Editable<Omit<Character['combat'], 'initiative' | 'dodge'>>
  resources: Record<keyof Character['resources'], { current: number | string | null }>
}

export function createEmptyDraft(mode: CharacterDraft['mode'] = 'new'): CharacterDraft {
  const attribute = () => ({ value: null, skills: [] })
  return {
    mode,
    identity: { name: null, race: null, ethics: null, mentality: null, style: null },
    racialTraits: [],
    attributes: {
      strength: attribute(), dexterity: attribute(), vitality: attribute(),
      intelligence: attribute(), wisdom: attribute(), energy: attribute(),
    },
    progression: { totalXp: null, availableXp: null, ethicsXp: null, mentalityXp: null, styleXp: null },
    money: null,
    equipment: { armor: [] },
    inventory: [], talents: [], miracles: [], masteries: [],
    resources: { health: { current: null }, mana: { current: null } },
    combat: {
      physicalProtection: null,
      magicalProtection: {
        fire: null, water: null, light: null, arcane: null, earth: null, wind: null, darkness: null,
      },
    },
  }
}

export function createCharacterId(generate = () => crypto.randomUUID().toString()) {
  return generate()
}

export function createManualAbility(data: Omit<CharacterAbility, 'id'>, generate?: () => string): CharacterAbility {
  return { ...data, id: 'manual:' + createCharacterId(generate) }
}

// Copiar únicamente los campos que admite CharacterAbility, incluso desde un salmo.
export function fromCatalog({ id, name, description, requirements, actionType, source }: CharacterAbility): CharacterAbility {
  const ability: CharacterAbility = { id, name }
  if (description !== undefined) ability.description = description
  if (requirements !== undefined) ability.requirements = requirements
  if (actionType !== undefined) ability.actionType = actionType
  if (source !== undefined) ability.source = source
  return ability
}
