import MasteriesSection from '../components/MasteriesSection'
import TalentsSection from '../components/TalentsSection'
import PsalmCard from '../components/PsalmCard'

import { wololo } from '../fixtures/wololo'
import { wololoPsalms } from '../fixtures/wololo-psalms'

// Talentos adquiridos por Wololo

const acquiredTalentIds = [
  'latido-de-emocion',
  'ritmo-del-combate',
  'devocion-a-deidad',
]

// Maestrías adquiridas por Wololo

const acquiredMasteryIds = [
  'midiendo-distancias',
  'paso-del-espadachin',
]

function AbilitiesPage() {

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
            {wololo.identity.name}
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

          {wololoPsalms.map((psalm) => (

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