import { useState } from 'react'

import {
  getMasteryById,
} from '../domain/uroboros/catalog/masteries'

interface MasteriesSectionProps {
  masteryIds: string[]
}

function MasteriesSection({
  masteryIds,
}: MasteriesSectionProps) {
  const [expandedId, setExpandedId] =
    useState<string | null>(null)

  function toggleMastery(id: string) {
    setExpandedId((current) =>
      current === id ? null : id,
    )
  }

  return (
    <section className="dashboard-section">
      <div className="section-heading">
        <h2>
          Maestrías ({masteryIds.length})
        </h2>
      </div>

      <div className="masteries-list">
        {masteryIds.map((id) => {
          const mastery = getMasteryById(id)

          if (!mastery) {
            return (
              <article
                className="mastery-card"
                key={id}
              >
                <strong>
                  Maestría no encontrada: {id}
                </strong>
              </article>
            )
          }

          const isExpanded = expandedId === id

          return (
            <article
              className="mastery-card"
              key={id}
            >
              <button
                type="button"
                className="mastery-toggle"
                aria-expanded={isExpanded}
                aria-controls={`mastery-${id}`}
                onClick={() => toggleMastery(id)}
              >
                <span>{mastery.name}</span>

                <span className="mastery-icon">
                  {isExpanded ? '−' : '+'}
                </span>
              </button>

              {isExpanded && (
                <div
                  id={`mastery-${id}`}
                  className="mastery-details"
                >
                  <div className="mastery-field">
                    <h4>Tipo de arma</h4>

                    <p>{mastery.weaponType}</p>
                  </div>

                  <div className="mastery-field">
                    <h4>Objetivo de desbloqueo</h4>

                    <p>{mastery.unlockObjective}</p>
                  </div>

                  <div className="mastery-field">
                    <h4>Recompensa</h4>

                    <p>{mastery.reward}</p>
                  </div>
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}

export default MasteriesSection