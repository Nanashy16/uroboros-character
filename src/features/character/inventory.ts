import type { Character } from '../../domain/uroboros/character'
import type { InventoryItem } from '../../domain/uroboros/equipment'

export type Movement =
  | { kind: 'Añadir' | 'Editar', id: string, name: string, category: string, tier?: number, quantity: number }
  | { kind: 'Incrementar' | 'Retirar' | 'Equipar' | 'Liberar', id: string, amount: number }
  | { kind: 'Consumir' | 'Eliminar', id: string }

export type InventoryCommit = (move: Movement, confirmed: boolean) => boolean

export function validCounts({ quantity, equippedQuantity }: InventoryItem) {
  return Number.isSafeInteger(quantity) && quantity >= 0 &&
    Number.isSafeInteger(equippedQuantity) && equippedQuantity >= 0 && equippedQuantity <= quantity
}

export function prepareInventory(base: Character, move: Movement, confirmed = false):
  { candidate: Character, error?: string, removal?: boolean, item?: InventoryItem } {
  const fail = (error: string) => ({ candidate: base, error })
  const { inventory } = base
  const { kind, id } = move
  if (!id.trim()) return fail('Falta el identificador.')
  const matches = inventory.filter(row => row.id === id)
  if (matches.length > 1 || (kind === 'Añadir' && matches.length)) return fail('Identificador duplicado.')
  const old = matches[0]
  if (kind !== 'Añadir' && !old) return fail('Objeto inexistente.')
  if (old && !validCounts(old)) return fail('Cantidades históricas incompatibles. Revisa los datos originales.')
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
    return { candidate: { ...base, inventory: inventory.filter(row => row !== old) }, removal: true }
  }
  if (old && item.name === old.name && item.category === old.category && item.tier === old.tier &&
    item.quantity === old.quantity && item.equippedQuantity === old.equippedQuantity) return fail('Sin cambios.')
  return { candidate: { ...base, inventory: old ? inventory.map(row => row === old ? item : row) : [...inventory, item] }, item }
}
