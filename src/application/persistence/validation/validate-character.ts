import type { Validator, Fields } from './validation-helpers'
import { consistent } from '../../../domain/uroboros/objects.ts'
import type { CharacterV1, CharacterV2 } from '../../../domain/uroboros/character'
import type { CharacterAbility } from '../../../domain/uroboros/abilities'
import type { Attribute } from '../../../domain/uroboros/attributes'
import type { Weapon, Instance, Lot, Assignment, Property } from '../../../domain/uroboros/equipment'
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

const common: Fields<Omit<CharacterV1,'equipment' | 'inventory'>> = {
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
}

export const characterSchema = object<CharacterV1>({
  ...common,
  equipment: object({
    mainHand: { optional: weapon }, secondaryHand: { optional: weapon },
    armor: array(object({ id: string, name: string, tier: number, durability: number })),
  }),
  inventory: array(object({
    id: string, name: string, category: string, tier: optionalNumber,
    quantity: number, equippedQuantity: number,
  })),
})

const shared = { id: string, name: string, category: string, tier: optionalNumber, notes: optionalText }
const lot = object<Lot>({
  ...shared, kind: check<'lot'>(v => v === 'lot','INVALID_TYPE','Lote inválido.'),
  quantity: number, equippedQuantity: number,
})
const instance = object<Omit<Instance,'equippedQuantity'>>({
  ...shared, kind: check<'instance'>(v => v === 'instance','INVALID_TYPE','Instancia inválida.'),
  quantity: check<1>(v => v === 1,'INVALID_TYPE','Una instancia contiene una unidad.'),
  properties: { optional: array(object<Property>({
    id:string, name:string, value:check<Property['value']>(v =>
      typeof v === 'string' || typeof v === 'boolean' || Number.isFinite(v),'INVALID_TYPE','Valor incompatible.'),
  })) },
  sourceLot: optionalText, origins: array(string), weapon: { optional: weapon },
  defense: { optional: object({id:string,name:string,tier:number,durability:number}) },
})
const shape = object<CharacterV2>({
  ...common,
  equipment: object({ assignments: array(object<Assignment>({itemId:string,slots:array(string)})) }),
  inventory: array<Lot | Instance>((value,path,issues) => {
    const kind = value && Object.getOwnPropertyDescriptor(value,'kind')?.value
    ;(kind === 'lot' ? lot : instance)(value,path,issues)
  }),
})

export const characterV2Schema: Validator<CharacterV2> = (value,path,issues) => {
  const before = issues.length
  shape(value,path,issues)
  if (issues.length === before && !consistent(value as CharacterV2))
    issues.push({path,code:'INVALID_STRUCTURE',message:'Identidad, cantidades o asignaciones incompatibles.'})
}

export function validateCharacter(input: unknown) {
  return validate(input, characterSchema)
}
