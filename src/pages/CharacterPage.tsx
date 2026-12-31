import AttributeCard from '../components/AttributeCard'

import { IdentityEditor, type EditorProps } from './IdentityEditor'

import { AttributeEditor, type AttributeCommit } from './AttributeEditor'
import { keys, labels, stats, statKeys } from '../features/character/attributes'
import { calculateCharacterStats } from '../domain/uroboros/rules/character-stats'

function CharacterPage({ character, commitAttributes, ...editor }: EditorProps & { commitAttributes: AttributeCommit }) {
  const values = calculateCharacterStats(character)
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

        <AttributeEditor character={character} ready={editor.ready} commit={commitAttributes} />
        <div className="sheet-stats">
          {statKeys.map(key => <span key={key}>{stats[key]} <strong>{values[key]}</strong></span>)}
        </div>
        <div className="attributes-grid">
          {keys.map(key => <AttributeCard key={key} name={labels[key]} attribute={character.attributes[key]} />)}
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