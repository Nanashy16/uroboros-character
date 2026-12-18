export interface Weapon {
  id: string
  name: string
  tier: number
  impact: number
  damage: string
}

export interface Armor {
  id: string
  name: string
  tier: number
  durability: number
}

export interface InventoryItem {
  id: string
  name: string
  category: string
  tier?: number
  quantity: number
  equippedQuantity: number
}

export interface CharacterEquipment {
  mainHand?: Weapon
  secondaryHand?: Weapon
  armor: Armor[]
}