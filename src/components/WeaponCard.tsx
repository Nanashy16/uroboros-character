import { isV2, type Character } from '../domain/uroboros/character'

export function WeaponDetails({character,id}: {character: Character, id: string}) {
  if (!isV2(character)) return null
  const item=character.inventory.find(row=>row.id===id)
  if (item?.kind!=='instance') return null
  return <>
    <small>ID {id}</small>
    {item.notes && <p>{item.notes}</p>}
    {item.properties?.map(p=><p key={p.id}>{p.name} · {String(p.value)}</p>)}
  </>
}

import type { Weapon } from '../domain/uroboros/equipment'

interface WeaponCardProps {
  character: Character
  weapon: Weapon
  slot: string
}

function WeaponCard({
  character, weapon,
  slot,
}: WeaponCardProps) {
  const impact =
    weapon.impact > 0
      ? `+${weapon.impact}`
      : `${weapon.impact}`

  return (
    <article className="dashboard-card weapon-card">
      <div className="weapon-header">
        <div>
          <span className="weapon-slot">
            {slot}
          </span>

          <h3>
            {weapon.name} T{weapon.tier}
          </h3>
        </div>

        <span className="weapon-impact">
          {impact}
        </span>
      </div>

      <div className="weapon-data">
        <span>Daño</span>

        <strong>{weapon.damage}</strong>
      </div>
      <WeaponDetails character={character} id={weapon.id}/>
    </article>
  )
}

export default WeaponCard
