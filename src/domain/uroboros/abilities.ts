export interface CharacterAbility {
  id: string
  name: string
  description?: string

  requirements?: string
  actionType?: string
  source?: string
}

export type CharacterTalent = CharacterAbility

export type CharacterMiracle = CharacterAbility

export type CharacterMastery = CharacterAbility
export interface Miracle {
  id: string
  name: string
  actionType: string
  range: string
  duration: string
  area: string
  description: string
}

export interface Psalm {
  id: string
  name: string
  deity: string

  manaCost: number

  requirements?: string
  description?: string

  miracles: Miracle[]
}