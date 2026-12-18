export interface Resource {
  current: number
  maximum: number
}

export interface CharacterResources {
  health: Resource
  mana: Resource
}