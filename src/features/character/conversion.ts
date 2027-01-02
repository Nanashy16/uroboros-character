import { isV2, type Character, type CharacterV2 } from '../../domain/uroboros/character.ts'
import type { Armor, Weapon, Instance, Lot } from '../../domain/uroboros/equipment'
import { consistent } from '../../application/persistence/validation/objects.ts'
import { validCounts } from './inventory.ts'

export type Choice = { source: string, newId: string, both?: boolean }
type Piece = { slot: string, data: Weapon | Armor }

export function pieces(c: Character) {
  const list: Piece[] = []
  if ('assignments' in c.equipment) return list
  const { mainHand, secondaryHand, armor } = c.equipment
  if (mainHand) list.push({slot:'mainHand',data:mainHand})
  if (secondaryHand) list.push({slot:'secondaryHand',data:secondaryHand})
  armor.forEach((data,i) => list.push({slot:'armor:'+i,data}))
  return list
}

export function convert(base: Character, choices: Choice[]): CharacterV2 | string {
  if (isV2(base)) return 'La ficha ya está en V2.'
  const lots: Lot[] = []
  const ids = new Set<string>()
  for (const row of base.inventory) {
    if (row.equippedQuantity === undefined || !validCounts(row) || !row.quantity)
      return 'Revisa primero las cantidades de «' + row.name + '». Se conservan las filas 0/0 hasta que decidas reponerlas o eliminarlas.'
    if (!row.id.trim() || ids.has(row.id)) return 'Hay identificadores de inventario ambiguos.'
    ids.add(row.id)
    lots.push({...row,kind:'lot'})
  }
  const sources = pieces(base)
  if (choices.length !== sources.length) return 'Revisa todas las piezas.'
  const result: CharacterV2 = { ...base, equipment:{assignments:[]}, inventory:[] }
  const instances: Instance[] = []
  for (const [i,{slot,data}] of sources.entries()) {
    const {source,newId,both} = choices[i]
    if (source === 'same') {
      const first = instances[0]?.weapon
      if (slot !== 'secondaryHand' || sources[0].slot !== 'mainHand' || !first || !('impact' in data) ||
        first.name !== data.name || first.tier !== data.tier || first.damage !== data.damage ||
        first.impact !== data.impact || result.equipment.assignments[0].slots.length !== 1)
        return 'Las dos manos contienen datos distintos. Resuelve la diferencia antes de unirlas.'
      instances[0].origins.push(slot,data.id)
      result.equipment.assignments[0].slots.push(slot)
      continue
    }
    if (both && (!('impact' in data) || sources.filter(p => 'impact' in p.data).length !== 1))
      return 'Revisa la ocupación de ambas manos.'
    const match = /^(reserved|free):(\d+)$/.exec(source)
    const lot = match && lots[Number(match[2])]
    if (!lot && source !== 'extra') return 'Indica el origen de cada pieza.'
    let id = newId
    if (lot) {
      if (match[1] === 'reserved') lot.equippedQuantity--
      lot.quantity--
      if (!validCounts(lot)) return 'El lote elegido no tiene suficientes unidades en esa condición.'
      if (!lot.quantity) id = lot.id
    }
    if (id !== lot?.id || !lot || lot.quantity) {
      if (!id.trim() || ids.has(id)) return 'Identificador nuevo duplicado.'
      ids.add(id)
    }
    const row: Instance = {
      id, kind:'instance', quantity:1, origins:[slot,data.id],
      name:lot ? lot.name : data.name, category:lot ? lot.category : 'impact' in data ? 'Armas' : 'Armaduras',
      ...(lot ? {sourceLot:lot.id} : {}),
      ...('impact' in data ? {weapon:{...data}} : {defense:{...data}}),
    }
    const tier = lot ? lot.tier : data.tier
    if (tier !== undefined) row.tier = tier
    instances.push(row)
    result.equipment.assignments.push({itemId:id,slots:both ? ['mainHand','secondaryHand'] : [slot]})
  }
  result.inventory = [...lots.filter(l => l.quantity), ...instances]
  return consistent(result) ? result : 'Revisa las asignaciones y cantidades.'
}
