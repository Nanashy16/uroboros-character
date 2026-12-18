import type { Character } from './character'

export const testCharacter: Character = {
  id: 'test-character',

  identity: {
    name: 'Personaje de prueba',
    race: 'Huma',
    ethics: 'Bueno',
    mentality: 'Legal',
    style: 'Habilidades',
  },

  racialTraits: [],

  progression: {
    totalXp: 0,
    availableXp: 0,
    ethicsXp: 0,
    mentalityXp: 0,
    styleXp: 0,
  },

  attributes: {
    strength: {
      value: 0,
      skills: [],
    },
    dexterity: {
      value: 0,
      skills: [],
    },
    vitality: {
      value: 0,
      skills: [],
    },
    intelligence: {
      value: 0,
      skills: [],
    },
    wisdom: {
      value: 0,
      skills: [],
    },
    energy: {
      value: 0,
      skills: [],
    },
  },

  resources: {
    health: {
      current: 20,
      maximum: 20,
    },
    mana: {
      current: 10,
      maximum: 10,
    },
  },

  combat: {
    initiative: 0,
    dodge: 10,
    physicalProtection: 0,

    magicalProtection: {
      fire: 0,
      water: 0,
      light: 0,
      arcane: 0,
      earth: 0,
      wind: 0,
      darkness: 0,
    },
  },

  equipment: {
    armor: [],
  },

  inventory: [],

  talents: [],
  miracles: [],
  masteries: [],

  money: 0,
}