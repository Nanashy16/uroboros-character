import { isV2, type Character } from './character.ts'
import type { CharacterEquipment, InventoryItem } from './equipment'

export function visibleRows(c: Character): InventoryItem[] {
  const equipped = new Set(isV2(c) ? c.equipment.assignments.map(a => a.itemId) : [])
  return c.inventory.map(row => row.equippedQuantity === undefined
    ? { ...row, equippedQuantity: Number(equipped.has(row.id)) } : row)
}

export function equipmentView(c: Character): CharacterEquipment {
  if (!('assignments' in c.equipment)) return c.equipment
  const result: CharacterEquipment = { armor: [] }
  const rows = new Map(c.inventory.map(row => [row.id, row]))
  for (const { itemId, slots } of c.equipment.assignments) {
    const row = rows.get(itemId)
    if (!row || !('kind' in row) || row.kind !== 'instance') continue
    if (row.defense) result.armor.push({ ...row.defense, id: itemId })
    if (row.weapon) {
      const key = slots.includes('mainHand') ? 'mainHand' : 'secondaryHand'
      result[key] = { ...row.weapon, id: itemId }
    }
  }
  return result
}

export function position(slot: string): string {
  if (slot === 'mainHand') return 'Mano principal'
  if (slot === 'secondaryHand') return 'Mano secundaria'
  if (slot.includes('+')) return 'Ambas manos'
  const [type,n] = slot.split(':')
  return (type === 'armor' ? 'Protección' : type === 'accessory' ? 'Accesorio' : 'Contenedor') + ' ' + (Number(n)+1)
}

export function twoHands(c: Character) {
  return isV2(c) && c.equipment.assignments.some(a => a.slots.length === 2)
}
