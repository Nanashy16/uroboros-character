export interface MagicalProtection {
  fire: number
  water: number
  light: number
  arcane: number
  earth: number
  wind: number
  darkness: number
}

export interface CombatState {
  initiative: number
  dodge: number
  physicalProtection: number
  magicalProtection: MagicalProtection
}