import { isV2, type Character, type CharacterV2 } from './character.ts'
import type { CharacterEquipment, InventoryItem, Instance, Property } from './equipment'

export function validProperties(properties: Property[]) {
  const keys = new Set<string>()
  return properties.every(({id,name,value}) => {
    if (!id.trim() || keys.has(id) || !name.trim()) return false
    keys.add(id)
    return typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)
  })
}

export function consistent(c: CharacterV2) {
  const items = new Map<string, Instance>()
  const ids = new Set<string>()
  for (const row of c.inventory) {
    if (!row.id.trim() || ids.has(row.id)) return false
    ids.add(row.id)
    if (row.kind === 'lot') {
      if (!Number.isSafeInteger(row.quantity) || row.quantity < 1 ||
        !Number.isSafeInteger(row.equippedQuantity) || row.equippedQuantity < 0 ||
        row.equippedQuantity > row.quantity) return false
    } else {
      if (row.origins.length > 4 || !validProperties(row.properties ?? [])) return false
      if (row.quantity !== 1 || (row.weapon && row.defense) ||
        (row.defense && row.defense.durability < 0)) return false
      items.set(row.id, row)
    }
  }
  const occupied = new Set<string>()
  for (const { itemId, slots } of c.equipment.assignments) {
    const row = items.get(itemId)
    if (!row || !slots.length || slots.length > (row.weapon ? 2 : 1)) return false
    items.delete(itemId)
    for (const slot of slots) {
      if (occupied.has(slot)) return false
      occupied.add(slot)
      if (row.weapon ? !['mainHand','secondaryHand'].includes(slot) :
        row.defense ? !/^armor:(0|[1-9][0-9]*)$/.test(slot) : !/^(accessory|container):(0|[1-9][0-9]*)$/.test(slot)) return false
    }
  }
  return true
}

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
