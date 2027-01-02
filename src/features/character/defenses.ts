import { isV2, type Character } from '../../domain/uroboros/character.ts'
import type { Instance, Property } from '../../domain/uroboros/equipment'
import { consistent } from '../../application/persistence/validation/objects.ts'

export const types = ['Armadura corporal','Ropaje','Casco','Guantes','Botas','Escudo','Anillo','Amuleto']
export const fields = ['Tipo de protección','Máximo','Física','Mágica','Penalización']
const key = (name:string) => 'uroboros.defense.v1.' + name
export const managed = (p:Property) => fields.some(name => p.id === key(name) && p.name === name)
export function values(unit?:Instance) {
  return fields.map(name => String(unit?.properties?.find(p=>managed(p) && p.name===name)?.value ?? ''))
}
export function status(current:number, [type,max]:string[]) {
  if (current===0 && max==='0' && ['Anillo','Amuleto'].includes(type)) return 'Cero nominal'
  return current===0 ? 'Agotada' : 'Disponible'
}
export type DefenseMove =
  | { kind:'Durabilidad', id:string, current:number }
  | { kind:'Protección', id:string, current:number, name:string, tier:number, details:string[] }
  | { kind:'Colocar', id:string, slot:string }

const valid = (n:number) => Number.isFinite(n) && n>=0 && n<=Number.MAX_SAFE_INTEGER
export function prepareDefense(base:Character, move:DefenseMove, confirmed:boolean) {
  const fail = (error:string) => ({candidate:base,error})
  const {id,kind} = move
  if ('current' in move && !valid(move.current)) return fail('Indica una durabilidad no negativa.')
  if (!isV2(base)) {
    if (!('armor' in base.equipment) || kind!=='Durabilidad' || base.equipment.armor.filter(p=>p.id===id).length!==1)
      return fail('Se necesita una pieza identificable.')
    const armor = base.equipment.armor.map(p=>p.id===id ? {...p,durability:move.current} : p)
    return {candidate:{...base,equipment:{...base.equipment,armor}}}
  }
  const row = base.inventory.find(r=>r.id===id)
  if (row?.kind!=='instance' || row.weapon || !consistent(base)) return fail('Revisa la pieza individual.')
  const assignments = base.equipment.assignments
  const equipped = assignments.some(a=>a.itemId===id)
  if (kind==='Colocar') {
    if (!row.defense || equipped) return fail('Selecciona una protección libre.')
    const displaced = assignments.filter(a=>a.slots.includes(move.slot)).map(a=>a.itemId)
    const next = [...assignments.filter(a=>!displaced.includes(a.itemId)),{itemId:id,slots:[move.slot]}]
    const candidate = {...base,equipment:{assignments:next}}
    if (!consistent(candidate)) return fail('Elige una posición de protección.')
    if (!ringsAllowed(candidate)) return fail('Solo puedes llevar dos anillos.')
    return {candidate:displaced.length && !confirmed ? base : candidate,displaced}
  }
  const old = row.defense
  const unit = {...row}
  if (kind==='Protección') {
    if (!old && equipped) return fail('Libera la unidad antes de convertirla en protección.')
    if (!move.name.trim() || !valid(move.tier) || !Number.isSafeInteger(move.tier)) return fail('Revisa el nombre y el tier.')
    const [type,...numbers] = move.details
    if (move.details.length!==fields.length || (type && !types.includes(type)) ||
      numbers.some(v=>v!=='' && (!/^\d+(?:\.\d+)?$/.test(v) || !valid(Number(v)))))
      return fail('Revisa el tipo y los valores no negativos.')
    const props = row.properties?.filter(p=>!managed(p)) ?? []
    for (const [i,v] of move.details.entries()) {
      if (!v) continue
      const name = fields[i]
      props.push({id:key(name),name,value:i ? Number(v) : v})
    }
    if (props.length) unit.properties=props
    else delete unit.properties
    if (!old || old.name===row.name) unit.name=move.name
    if (!old || old.tier===row.tier) unit.tier=move.tier
    unit.defense={id:old?.id ?? id,name:move.name,tier:move.tier,durability:move.current}
  } else {
    if (!old) return fail('Falta la protección.')
    unit.defense={...old,durability:move.current}
  }
  const max=values(unit)[1]
  if (max!=='' && !(move.current<=Number(max))) return fail('La durabilidad supera el máximo indicado.')
  const candidate={...base,inventory:base.inventory.map(r=>r===row ? unit : r)}
  if (!consistent(candidate)) return fail('Revisa las propiedades de la pieza.')
  if (!ringsAllowed(candidate)) return fail('Solo puedes llevar dos anillos.')
  return {candidate}
}

export function ringsAllowed(c:Character) {
  if (!isV2(c)) return true
  const worn=new Set(c.equipment.assignments.map(a=>a.itemId))
  return c.inventory.filter(r=>r.kind==='instance' && r.defense && worn.has(r.id) && values(r)[0]==='Anillo').length<=2
}
