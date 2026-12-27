import MasteriesSection from '../components/MasteriesSection'
import TalentsSection from '../components/TalentsSection'
import PsalmCard from '../components/PsalmCard'

import { getMasteryById } from '../domain/uroboros/catalog/masteries'
import { getTalentById } from '../domain/uroboros/catalog/talents'
import type { CharacterAbility } from '../domain/uroboros/abilities'
import type { Character } from '../domain/uroboros/character'
import { psalmsCatalog } from '../domain/uroboros/catalog/miracles'

function Additional({title,items}:{title:string;items:CharacterAbility[]}){
  if (!items.length) return null
  return <section className="dashboard-section">
    <h2>{title} ({items.length})</h2>
    {items.map(item=><details key={item.id}>
      <summary>{item.name}</summary>
      {item.description && <p>{item.description}</p>}
      {item.requirements && <p>Requisitos · {item.requirements}</p>}
      {item.actionType && <p>Acción · {item.actionType}</p>}
      {item.source && <p>Fuente · {item.source}</p>}
    </details>)}
  </section>
}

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

      <Additional title="Talentos personalizados" items={character.talents.filter((_,i)=>!getTalentById(acquiredTalentIds[i]))}/>
      <Additional title="Milagros individuales" items={character.miracles.filter(m=>!psalmsCatalog.some(p=>p.id===m.id))}/>
      {/* MILAGROS DE KOR */}

      <section className="dashboard-section">

        <div className="section-heading">
          <h2>
            Salmos de Kor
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

      <Additional title="Maestrías personalizadas" items={character.masteries.filter(m=>!getMasteryById(m.id))}/>
      {/* MAESTRÍAS */}

      <MasteriesSection
        masteryIds={acquiredMasteryIds}
      />

    </>
  )

}

export default AbilitiesPage