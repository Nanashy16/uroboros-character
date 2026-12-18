import type { Weapon } from '../domain/uroboros/equipment'

interface WeaponCardProps {
  weapon: Weapon
  slot: string
}

function WeaponCard({
  weapon,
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
    </article>
  )
}

export default WeaponCard
