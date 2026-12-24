import type { Character } from '../../../domain/uroboros/character'
import type { CharacterAbility } from '../../../domain/uroboros/abilities'
import type { Attribute } from '../../../domain/uroboros/attributes'
import type { Weapon } from '../../../domain/uroboros/equipment'
import type { Resource } from '../../../domain/uroboros/resources'
import { array, check, number, object, string, validate } from './validation-helpers.ts'

const optionalNumber = { optional: number }
const optionalText = { optional: string }
const attribute = object<Attribute>({
  value: number,
  skills: array(object({ id: string, name: string, value: number })),
})
const resource = object<Resource>({ current: number, maximum: number })
const weapon = object<Weapon>({
  id: string, name: string, tier: number, impact: number, damage: string,
})
const abilities = array(object<CharacterAbility>({
  id: string, name: string, description: optionalText, requirements: optionalText,
  actionType: optionalText, source: optionalText,
}))

export const characterSchema = object<Character>({
  id: check<string>(v => typeof v === 'string' && v.trim().length > 0,
    'INVALID_IDENTIFIER', 'Se esperaba un identificador de personaje no vacío.'),
  identity: object({
    name: string, race: string, ethics: string, mentality: string, style: string,
    biography: optionalText,
  }),
  racialTraits: array(object({ id: string, name: string, description: string })),
  progression: object({
    totalXp: number, availableXp: number, ethicsXp: number, mentalityXp: number, styleXp: number,
  }),
  attributes: object({
    strength: attribute, dexterity: attribute, vitality: attribute,
    intelligence: attribute, wisdom: attribute, energy: attribute,
  }),
  resources: object({ health: resource, mana: resource }),
  combat: object({
    initiative: number, dodge: number, physicalProtection: number,
    magicalProtection: object({
      fire: number, water: number, light: number, arcane: number,
      earth: number, wind: number, darkness: number,
    }),
  }),
  equipment: object({
    mainHand: { optional: weapon }, secondaryHand: { optional: weapon },
    armor: array(object({ id: string, name: string, tier: number, durability: number })),
  }),
  inventory: array(object({
    id: string, name: string, category: string, tier: optionalNumber,
    quantity: number, equippedQuantity: number,
  })),
  talents: abilities,
  miracles: abilities,
  masteries: abilities,
  money: number,
  ruleModifiers: { optional: object({
    penalty: optionalNumber,
    maxHealthBonus: optionalNumber, maxHealthReduction: optionalNumber, maxHealthMultiplier: optionalNumber,
    maxManaBonus: optionalNumber, maxManaReduction: optionalNumber, maxManaMultiplier: optionalNumber,
    initiativeBonus: optionalNumber, initiativeReduction: optionalNumber,
    dodgeEquipmentBonus: optionalNumber, dodgeTemporaryBonus: optionalNumber, dodgeReduction: optionalNumber,
  }) },
})

export function validateCharacter(input: unknown) {
  return validate(input, characterSchema)
}
