import { useState } from 'react'

import {
  getTalentById,
} from '../domain/uroboros/catalog/talents'

interface TalentsSectionProps {
  talentIds: string[]
}

function TalentsSection({
  talentIds,
}: TalentsSectionProps) {

  const [expandedTalent, setExpandedTalent] =
    useState<string | null>(null)

  const talents = talentIds
    .map((id) => getTalentById(id))
    .filter((talent) => talent !== undefined)

  function toggleTalent(id: string) {
    setExpandedTalent(
      expandedTalent === id ? null : id
    )
  }

  return (
    <section className="dashboard-section">

      <div className="section-heading">
        <h2>
          Talentos ({talents.length})
        </h2>
      </div>

      <div className="talents-list">

        {talents.map((talent) => {

          const isExpanded =
            expandedTalent === talent.id

          return (

            <article
              key={talent.id}
              className="talent-card"
            >

              <button
                type="button"
                className="talent-toggle"
                onClick={() =>
                  toggleTalent(talent.id)
                }
                aria-expanded={isExpanded}
                aria-controls={`talent-${talent.id}`}
              >

                <span>
                  {talent.name}
                </span>

                <span
                  className="talent-icon"
                  aria-hidden="true"
                >
                  {isExpanded ? '−' : '+'}
                </span>

              </button>

              {isExpanded && (

                <div
                  id={`talent-${talent.id}`}
                  className="talent-details"
                >

                  <div className="talent-field">
                    <h4>Atributo</h4>
                    <p>{talent.attribute}</p>
                  </div>

                  <div className="talent-field">
                    <h4>Arquetipo</h4>
                    <p>{talent.archetype}</p>
                  </div>

                  <div className="talent-field">
                    <h4>Requisitos</h4>
                    <p>{talent.requirements}</p>
                  </div>

                  <div className="talent-field">
                    <h4>Efectos</h4>
                    <p>{talent.description}</p>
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

export default TalentsSection