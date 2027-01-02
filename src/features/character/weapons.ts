import { consistent } from '../../application/persistence/validation/objects.ts'
import { isV2, type Character } from '../../domain/uroboros/character.ts'
import type { Instance, Property, Weapon } from '../../domain/uroboros/equipment'

export type WeaponMove =
  | { kind: 'Crear arma' | 'Editar arma' | 'Especializar', id: string, data: Omit<Weapon,'id'>,
      category: string, notes: string, properties: Property[] }
  | { kind: 'Empuñar' | 'Intercambiar', id: string, slots: string[] }

export function prepareWeapon(base: Character, move: WeaponMove, confirmed: boolean) {
  const fail = (error: string) => ({candidate:base,error})
  if (!isV2(base) || !consistent(base)) return fail('Revisa el inventario V2.')
  const {id,kind} = move
  const row = base.inventory.find(r=>r.id===id)
  const assignments = base.equipment.assignments
  const current = assignments.find(a=>a.itemId===id)
  if (row && (row.kind !== 'instance' || row.defense)) return fail('Se necesita una pieza individual sin defensa.')

  if ('data' in move) {
    if ((kind==='Crear arma') !== !row || (kind==='Editar arma') !== !!row?.weapon)
      return fail('La pieza ya no corresponde a esta operación.')
    if (current && !row?.weapon) return fail('Libera la pieza antes de especializarla.')
    const {name,tier,impact,damage} = move.data
    const old = row?.weapon
    if ((!name.trim() && name!==old?.name) || (!damage.trim() && damage!==old?.damage) ||
        (!move.category.trim() && move.category!==row?.category)) return fail('Completa nombre, categoría y daño.')
    if (tier!==old?.tier && (!Number.isSafeInteger(tier) || tier<0)) return fail('Indica un tier entero no negativo.')
    if (!Number.isFinite(impact)) return fail('Indica un impacto numérico.')
    const unit: Instance = {
      ...(row ?? {kind:'instance',id,quantity:1,origins:[]}),
      category:move.category,
      name:row && row.name!==(old?.name ?? name) ? row.name : name,
      weapon:{id:old?.id ?? id,name,tier,impact,damage}
    }
    if (!row || row.tier===(old?.tier ?? tier)) unit.tier=tier
    if (move.notes || row?.notes!==undefined) unit.notes=move.notes
    if (move.properties.length || row?.properties) unit.properties=structuredClone(move.properties)
    if (old && old.name===name && old.tier===tier && old.impact===impact && old.damage===damage &&
        unit.category===row?.category && unit.notes===row?.notes &&
        JSON.stringify(unit.properties)===JSON.stringify(row?.properties)) return fail('Sin cambios.')
    const inventory = row ? base.inventory.map(r=>r===row ? unit : r) : [...base.inventory,unit]
    const candidate={...base,inventory}
    return consistent(candidate) ? {candidate} : fail('Revisa la identidad y las propiedades.')
  }

  if (!row?.weapon) return fail('Selecciona un arma individual.')
  const {slots} = move
  if (kind==='Intercambiar') {
    const hands=assignments.filter(a=>a.slots.some(s=>s==='mainHand'||s==='secondaryHand'))
    if (!current || hands.length!==2) return fail('Se necesita un arma en cada mano.')
    const [a,b]=hands
    return {candidate:{...base,equipment:{assignments:assignments.map(entry=>
      entry===a ? {...a,slots:b.slots} : entry===b ? {...b,slots:a.slots} : entry)}}}
  }
  if (current && current.slots.length===slots.length && current.slots.every(s=>slots.includes(s)))
    return fail('El arma ya ocupa esa posición.')
  const others=assignments.filter(a=>a!==current)
  const displaced=others.filter(a=>a.slots.some(s=>slots.includes(s)))
  const next=others.filter(a=>!displaced.includes(a))
  next.push({itemId:id,slots:[...slots]})
  const candidate={...base,equipment:{assignments:next}}
  if (!consistent(candidate)) return fail('Elige una posición de manos válida.')
  return {candidate:displaced.length && !confirmed ? base : candidate, displaced:displaced.map(a=>a.itemId)}
}
