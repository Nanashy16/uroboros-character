import MasteriesSection from '../components/MasteriesSection'
import TalentsSection from '../components/TalentsSection'
import PsalmCard from '../components/PsalmCard'

import type { Character } from '../domain/uroboros/character'
import { psalmsCatalog } from '../domain/uroboros/catalog/miracles'

function AbilitiesPage({ character }: { character: Character }) {
  const acquiredTalentIds = character.talents.map(({ id }) =>
    id === 'devocion-deidad' ? 'devocion-a-deidad' : id,
  )
  const acquiredMasteryIds = character.masteries.map(({ id }) => id)
  const psalms = psalmsCatalog.filter((psalm) =>
    character.miracles.some(({ id }) => id === psalm.id),
  )

  return (
    <>

      {/* ENCABEZADO */}

      <section className="character-header">

        <div>

          <span className="eyebrow">
            Capacidades
          </span>

          <h2>
            Talentos, milagros y maestrías
          </h2>

          <p className="character-description">
            Capacidades adquiridas por{' '}
            {character.identity.name}
          </p>

        </div>

      </section>

      {/* TALENTOS */}

      <TalentsSection
        talentIds={acquiredTalentIds}
      />

      {/* MILAGROS DE KOR */}

      <section className="dashboard-section">

        <div className="section-heading">
          <h2>
            Milagros de Kor
          </h2>
        </div>

        <p className="miracles-intro">
          Selecciona un salmo para consultar
          sus milagros.
        </p>

        <div className="psalms-list">

          {psalms.map((psalm) => (

            <PsalmCard
              key={psalm.id}
              psalm={psalm}
            />

          ))}

        </div>

      </section>

      {/* MAESTRÍAS */}

      <MasteriesSection
        masteryIds={acquiredMasteryIds}
      />

    </>
  )

}

export default AbilitiesPage