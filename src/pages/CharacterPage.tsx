import AttributeCard from '../components/AttributeCard'

import { IdentityEditor, type EditorProps } from './IdentityEditor'

function CharacterPage({ character, ...editor }: EditorProps) {
  return (
    <>
      <section className="character-header">
        <div>
          <span className="eyebrow">
            Ficha de personaje
          </span>

          <h2>{character.identity.name}</h2>

          <p className="character-description">
            {character.identity.race} ·{' '}
            {character.identity.ethics} ·{' '}
            {character.identity.mentality} ·{' '}
            {character.identity.style}
          </p>
        </div>

        <div className="character-summary">
          <div>
            <span>XP total</span>

            <strong>
              {character.progression.totalXp}
            </strong>
          </div>

          <div>
            <span>XP disponible</span>

            <strong>
              {character.progression.availableXp}
            </strong>
          </div>
        </div>
      </section>

      <IdentityEditor character={character} {...editor} />

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Atributos y habilidades</h2>
        </div>

        <div className="attributes-grid">
          <AttributeCard
            name="Fuerza"
            attribute={character.attributes.strength}
          />

          <AttributeCard
            name="Destreza"
            attribute={character.attributes.dexterity}
          />

          <AttributeCard
            name="Vitalidad"
            attribute={character.attributes.vitality}
          />

          <AttributeCard
            name="Inteligencia"
            attribute={character.attributes.intelligence}
          />

          <AttributeCard
            name="Sabiduría"
            attribute={character.attributes.wisdom}
          />

          <AttributeCard
            name="Energía"
            attribute={character.attributes.energy}
          />
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Rasgos raciales</h2>
        </div>

        <div className="traits-grid">
          {character.racialTraits.map((trait, index) => (
            <article
              className="trait-card"
              key={index}
            >
              <h3>{trait.name}</h3>

              <p>{trait.description}</p>
            </article>
          ))}
        </div>
      </section>

      {character.identity.biography && (
        <section className="dashboard-section">
          <div className="section-heading">
            <h2>Biografía</h2>
          </div>

          <article className="biography-card">
            <p>
              {character.identity.biography}
            </p>
          </article>
        </section>
      )}
    </>
  )
}

export default CharacterPage