interface CombatCardProps {
  initiative: number
  dodge: number
  penalty: number
  physicalProtection: number
}

function CombatCard({
  initiative,
  dodge,
  penalty,
  physicalProtection,
}: CombatCardProps) {
  return (
    <article className="dashboard-card combat-card">
      <div className="dashboard-stat">
        <span>Iniciativa</span>
        <strong>{initiative}</strong>
      </div>

      <div className="dashboard-stat">
        <span>Esquiva</span>
        <strong>{dodge}</strong>
      </div>

      <div className="dashboard-stat">
        <span>Penalización</span>
        <strong>{penalty}</strong>
      </div>

      <div className="dashboard-stat">
        <span>Protección física</span>
        <strong>{physicalProtection}</strong>
      </div>
    </article>
  )
}

export default CombatCard