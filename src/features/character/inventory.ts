import { managed, prepareDefense, ringsAllowed, type DefenseMove } from './defenses.ts'
import { prepareWeapon, type WeaponMove } from './weapons.ts'
import { consistent, validProperties } from '../../application/persistence/validation/objects.ts'
import { visibleRows } from '../../domain/uroboros/objects.ts'
import { isV2 } from '../../domain/uroboros/character.ts'
import type { Character } from '../../domain/uroboros/character'
import type { InventoryItem, Instance, Property } from '../../domain/uroboros/equipment'

export type Movement = WeaponMove | DefenseMove
  | { kind: 'Individualizar', id: string, newId: string, notes: string, properties?: Property[] }
  | { kind: 'Asignar', id: string, slots: string[] }
  | { kind: 'Añadir' | 'Editar', id: string, name: string, category: string, tier?: number, quantity: number, notes?: string, properties?: Property[] }
  | { kind: 'Incrementar' | 'Retirar' | 'Equipar' | 'Liberar', id: string, amount: number }
  | { kind: 'Consumir' | 'Eliminar', id: string }

export type InventoryCommit = (move: Movement, confirmed: boolean) => boolean

export function validCounts({ quantity, equippedQuantity }: InventoryItem) {
  return Number.isSafeInteger(quantity) && quantity >= 0 &&
    Number.isSafeInteger(equippedQuantity) && equippedQuantity >= 0 && equippedQuantity <= quantity
}

export function prepareInventory(base: Character, move: Movement, confirmed = false):
  { candidate: Character, error?: string, displaced?: string[], removal?: boolean, item?: InventoryItem } {
  const fail = (error: string) => ({ candidate: base, error })
  if (move.kind==='Protección' || move.kind==='Durabilidad' || move.kind==='Colocar')
    return prepareDefense(base,move,confirmed)
  if ('properties' in move && move.properties && !validProperties(move.properties))
    return fail('Revisa los nombres y valores de las propiedades.')
  if ('data' in move || move.kind === 'Empuñar' || move.kind === 'Intercambiar')
    return prepareWeapon(base,move,confirmed)
  const inventory = visibleRows(base)
  const { kind, id } = move
  if (!id.trim()) return fail('Falta el identificador.')
  const matches = inventory.filter(row => row.id === id)
  if (matches.length > 1 || (kind === 'Añadir' && matches.length)) return fail('Identificador duplicado.')
  const old = matches[0]
  if (kind !== 'Añadir' && !old) return fail('Objeto inexistente.')
  if (old && !validCounts(old)) return fail('Cantidades históricas incompatibles. Revisa los datos originales.')
  const original = base.inventory.find(r => r.id === id)
  const instance = original && 'kind' in original && original.kind === 'instance' ? original : undefined
  if (kind === 'Individualizar') {
    if (!isV2(base) || instance || old.quantity <= old.equippedQuantity) return fail('Selecciona una unidad libre de un lote.')
    const key = old.quantity === 1 ? id : move.newId
    if (!key.trim() || (old.quantity > 1 && inventory.some(i => i.id === key))) return fail('Identificador duplicado.')
    const unit: Instance = { name:old.name,category:old.category, kind:'instance', id:key, quantity:1,
      sourceLot:id, notes:move.notes, origins:[] }
    if (move.properties?.length) unit.properties = structuredClone(move.properties)
    if (old.tier !== undefined) unit.tier = old.tier
    const rows = base.inventory.slice()
    const index = rows.findIndex(r => r.id === id)
    const lot = rows[index]
    if (lot.kind !== 'lot') return fail('Lote inválido.')
    rows.splice(index, 1, ...(lot.quantity === 1 ? [] : [{...lot,quantity:lot.quantity-1}]),
      unit)
    return {candidate:{...base,inventory:rows},item:{...unit,equippedQuantity:0}}
  }
  if (kind === 'Asignar' || (instance && kind === 'Liberar')) {
    if (!isV2(base) || !instance) return fail('Se necesita una pieza individual.')
    if (kind === 'Liberar' && (!old.equippedQuantity || move.amount !== 1)) return fail('La pieza no está equipada.')
    if (kind === 'Asignar' && old.equippedQuantity) return fail('Libera la pieza antes de reasignarla.')
    const assignments = base.equipment.assignments.filter(a => a.itemId !== id)
    if (kind === 'Asignar') assignments.push({itemId:id,slots:[...move.slots]})
    const candidate = {...base,equipment:{assignments}}
    if (!ringsAllowed(candidate)) return fail('Solo puedes llevar dos anillos.')
    if (!consistent(candidate)) return fail('Posición incompatible u ocupada. Libera primero la posición.')
    return {candidate,item:{...old,equippedQuantity:Number(kind === 'Asignar')}}
  }
  if (instance && (kind === 'Incrementar' || kind === 'Equipar' || ('quantity' in move && move.quantity !== 1)))
    return fail('Una pieza individual mantiene una sola unidad.')
  const item: InventoryItem = old ? { ...old } : { id, name: '', category: '', quantity: 0, equippedQuantity: 0 }
  if ('quantity' in move) {
    if (!move.name.trim() || !move.category.trim()) return fail('Completa nombre y categoría.')
    if (move.tier !== undefined && move.tier !== old?.tier &&
      (!Number.isSafeInteger(move.tier) || move.tier < 0)) return fail('Tier debe ser un entero no negativo.')
    item.name = move.name
    item.category = move.category
    item.quantity = move.quantity
    if (move.tier !== undefined) item.tier = move.tier
    else delete item.tier
  } else if ('amount' in move) {
    if (!Number.isSafeInteger(move.amount) || move.amount <= 0) return fail('Indica unidades enteras positivas.')
    if (kind === 'Equipar' || kind === 'Liberar') item.equippedQuantity += kind === 'Equipar' ? move.amount : -move.amount
    else item.quantity += kind === 'Incrementar' ? move.amount : -move.amount
  } else item.quantity = kind === 'Eliminar' ? 0 : item.quantity - 1

  if (!Number.isSafeInteger(item.quantity) || item.quantity < 0) return fail('Total fuera de rango.')
  if (!validCounts(item)) return fail('Revisa las unidades disponibles. Libera primero las equipadas antes de retirarlas.')
  if (item.quantity === 0) {
    if (kind !== 'Retirar' && kind !== 'Consumir' && kind !== 'Eliminar')
      return fail('Indica un total positivo. Para borrar usa Eliminar.')
    if (confirmed !== true) return { candidate: base, removal: true }
    return { candidate: { ...base, inventory: base.inventory.filter(row => row.id !== id) }, removal: true }
  }
  const properties = 'properties' in move && move.properties ? move.properties : instance?.properties
  if (instance?.defense && JSON.stringify(properties?.filter(managed) ?? []) !== JSON.stringify(instance.properties?.filter(managed) ?? []))
    return fail('Edita estos datos en Protecciones.')
  const notes = 'notes' in move && move.notes !== undefined && (move.notes || instance?.notes !== undefined)
    ? move.notes : instance?.notes
  if (old && JSON.stringify(properties ?? []) === JSON.stringify(instance?.properties ?? []) &&
    notes === instance?.notes && item.name === old.name && item.category === old.category && item.tier === old.tier &&
    item.quantity === old.quantity && item.equippedQuantity === old.equippedQuantity) return fail('Sin cambios.')
  const next = instance ? { ...instance, name:item.name, category:item.category } :
    isV2(base) ? { ...item, kind:'lot' as const } : item
  if (instance && 'origins' in next) {
    if (properties?.length) next.properties = structuredClone(properties)
    else delete next.properties
    if (notes !== undefined) next.notes = notes
    if (item.tier === undefined) delete next.tier
    else next.tier = item.tier
  }
  const rows = old ? base.inventory.map(row => row.id === id ? next : row) : [...base.inventory,next]
  return { candidate: { ...base, inventory: rows }, item }
}
