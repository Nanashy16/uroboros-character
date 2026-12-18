import type { Miracle } from '../domain/uroboros/abilities'

interface MiracleCardProps {
  miracle: Miracle
  manaCost: number
}

function MiracleCard({
  miracle,
  manaCost,
}: MiracleCardProps) {
  return (
    <details className="miracle-card">
      <summary className="miracle-summary">
        <div>
          <h4>{miracle.name}</h4>

          <span className="miracle-type">
            {miracle.actionType}
          </span>
        </div>

        <span
          className="ability-expand"
          aria-hidden="true"
        >
          +
        </span>
      </summary>

      <div className="miracle-content">
        <div className="miracle-metadata">
          <span>Coste base del salmo</span>
          <strong>{manaCost} PM</strong>
        </div>

        <div className="miracle-metadata">
          <span>Activación</span>
          <strong>{miracle.actionType}</strong>
        </div>

        <div className="miracle-metadata">
          <span>Alcance</span>
          <strong>{miracle.range}</strong>
        </div>

        <div className="miracle-metadata">
          <span>Duración</span>
          <strong>{miracle.duration}</strong>
        </div>

        <div className="miracle-metadata">
          <span>Área</span>
          <strong>{miracle.area}</strong>
        </div>

        <div className="miracle-effect">
          <h5>Efecto</h5>

          <p>{miracle.description}</p>
        </div>
      </div>
    </details>
  )
}

export default MiracleCard