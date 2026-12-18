import type { Skill } from './skills'

export interface Attribute {
  value: number
  skills: Skill[]
}

export interface CharacterAttributes {
  strength: Attribute
  dexterity: Attribute
  vitality: Attribute
  intelligence: Attribute
  wisdom: Attribute
  energy: Attribute
}