import type { Psalm } from '../domain/uroboros/abilities'

import MiracleCard from './MiracleCard'

interface PsalmCardProps {
  psalm: Psalm
}

function PsalmCard({
  psalm,
}: PsalmCardProps) {
  return (
    <details className="psalm-card">
      <summary className="psalm-summary">
        <div>
          <span className="psalm-deity">
            {psalm.deity}
          </span>

          <h3>{psalm.name}</h3>

          <span className="psalm-info">
            {psalm.miracles.length} milagros
            {' · '}
            {psalm.manaCost} PM
          </span>
        </div>

        <span
          className="ability-expand"
          aria-hidden="true"
        >
          +
        </span>
      </summary>

      <div className="psalm-content">
        {psalm.description && (
          <p className="psalm-description">
            {psalm.description}
          </p>
        )}

        {psalm.requirements && (
          <p className="psalm-requirements">
            <strong>Requisitos: </strong>
            {psalm.requirements}
          </p>
        )}

        <div className="psalm-miracles">
          {psalm.miracles.map((miracle) => (
            <MiracleCard
              key={miracle.id}
              miracle={miracle}
              manaCost={psalm.manaCost}
            />
          ))}
        </div>
      </div>
    </details>
  )
}

export default PsalmCard