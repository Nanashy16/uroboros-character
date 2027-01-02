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
export type Property = { id: string, name: string, value: string | number | boolean }
export type Lot = InventoryItem & { kind: 'lot', notes?: string }
export type Instance = Omit<InventoryItem,'equippedQuantity'> & {
  kind: 'instance'
  quantity: 1
  equippedQuantity?: never
  notes?: string
  properties?: Property[]
  sourceLot?: string
  weapon?: Weapon
  defense?: Armor
  origins: string[]
}
export type Assignment = { itemId: string, slots: string[] }
export type EquipmentV2 = { assignments: Assignment[] }
