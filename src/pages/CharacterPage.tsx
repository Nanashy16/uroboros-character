import AttributeCard from '../components/AttributeCard'

import { wololo } from '../fixtures/wololo'

function CharacterPage() {
  return (
    <>
      <section className="character-header">
        <div>
          <span className="eyebrow">
            Ficha de personaje
          </span>

          <h2>{wololo.identity.name}</h2>

          <p className="character-description">
            {wololo.identity.race} ·{' '}
            {wololo.identity.ethics} ·{' '}
            {wololo.identity.mentality} ·{' '}
            {wololo.identity.style}
          </p>
        </div>

        <div className="character-summary">
          <div>
            <span>XP total</span>

            <strong>
              {wololo.progression.totalXp}
            </strong>
          </div>

          <div>
            <span>XP disponible</span>

            <strong>
              {wololo.progression.availableXp}
            </strong>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Atributos y habilidades</h2>
        </div>

        <div className="attributes-grid">
          <AttributeCard
            name="Fuerza"
            attribute={wololo.attributes.strength}
          />

          <AttributeCard
            name="Destreza"
            attribute={wololo.attributes.dexterity}
          />

          <AttributeCard
            name="Vitalidad"
            attribute={wololo.attributes.vitality}
          />

          <AttributeCard
            name="Inteligencia"
            attribute={wololo.attributes.intelligence}
          />

          <AttributeCard
            name="Sabiduría"
            attribute={wololo.attributes.wisdom}
          />

          <AttributeCard
            name="Energía"
            attribute={wololo.attributes.energy}
          />
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Rasgos raciales</h2>
        </div>

        <div className="traits-grid">
          {wololo.racialTraits.map((trait) => (
            <article
              className="trait-card"
              key={trait.id}
            >
              <h3>{trait.name}</h3>

              <p>{trait.description}</p>
            </article>
          ))}
        </div>
      </section>

      {wololo.identity.biography && (
        <section className="dashboard-section">
          <div className="section-heading">
            <h2>Biografía</h2>
          </div>

          <article className="biography-card">
            <p>
              {wololo.identity.biography}
            </p>
          </article>
        </section>
      )}
    </>
  )
}

export default CharacterPage