import type { Character } from '../domain/uroboros/character'
import { equipmentView, position } from '../domain/uroboros/objects'
import { status, values } from '../features/character/defenses'

const elements = {
  fire: 'Fuego', water: 'Agua', light: 'Luz', arcane: 'Arcano',
  earth: 'Tierra', wind: 'Viento', darkness: 'Oscuridad',
}

export default function ProtectionSummary({character}: {character:Character}) {
  const {combat,equipment}=character
  const rows=new Map(character.inventory.map(r=>[r.id,r]))
  const slots=new Map('assignments' in equipment ? equipment.assignments.map(a=>[a.itemId,a.slots[0]]) : [])
  return <div style={{overflowWrap:'anywhere'}}>
    <p><strong>Protecciones manuales</strong> · Física {combat.physicalProtection}</p>
    <p>Mágicas · {(Object.keys(elements) as (keyof typeof elements)[]).map(key =>
      elements[key] + ' ' + combat.magicalProtection[key]).join(' · ')}</p>
    <p>Piezas equipadas · Sus valores no se suman a los manuales. «?» indica un dato desconocido.</p>
    {equipmentView(character).armor.map(p=>{
      const r=rows.get(p.id)
      const details=values(r && 'kind' in r && r.kind==='instance' ? r : undefined)
      const [type,max,physical,magic,penalty]=details
      const slot=slots.get(p.id)
      return <p key={p.id}><strong>{p.name} T{p.tier}</strong> · ID {p.id} {slot && position(slot)} · {type || '?'}
        <br/>Física {physical || '?'} · Mágica {magic || '?'} · Penalización {penalty || '?'}
        <br/>{status(p.durability,details)} · {p.durability} / {max || 'máximo desconocido'}</p>
    })}
  </div>
}
