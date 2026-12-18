import type { CharacterAbility } from '../domain/uroboros/abilities'

interface AbilityCardProps {
  ability: CharacterAbility
}

function AbilityCard({
  ability,
}: AbilityCardProps) {
  return (
    <details className="ability-card">
      <summary className="ability-summary">
        <div>
          <h3>{ability.name}</h3>

          {ability.source && (
            <span className="ability-source">
              {ability.source}
            </span>
          )}
        </div>

        <span
          className="ability-expand"
          aria-hidden="true"
        >
          +
        </span>
      </summary>

      <div className="ability-content">
        {ability.requirements && (
          <div className="ability-metadata">
            <span>Requisitos</span>

            <strong>
              {ability.requirements}
            </strong>
          </div>
        )}

        {ability.actionType && (
          <div className="ability-metadata">
            <span>Tipo</span>

            <strong>
              {ability.actionType}
            </strong>
          </div>
        )}

        {ability.description && (
          <p className="ability-description">
            {ability.description}
          </p>
        )}
      </div>
    </details>
  )
}

export default AbilityCard