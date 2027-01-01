import CombatDetail from '../components/CombatDetail'
import { SheetEditor, type Controls } from './SheetEditor'
import { xp } from '../application/creation/editor'
import { preparePurchase, type Purchase } from '../features/character/purchase'
import { award, destinations, prepareGrant, type Grant, counters, prepareExperience, startExperience, type ExperienceDraft } from '../features/character/experience'
import AttributeCard from '../components/AttributeCard'

import { IdentityEditor, type EditorProps } from './IdentityEditor'

import { AttributeEditor, type AttributeCommit } from './AttributeEditor'
import { keys, labels, stats, statKeys } from '../features/character/attributes'
import { calculateCharacterStats } from '../domain/uroboros/rules/character-stats'

function CharacterPage({ character, commitAttributes, commitExperience, commitGrant, commitPurchase, ...editor }: EditorProps & {
  commitAttributes: AttributeCommit
  commitPurchase: (target: Purchase, accepted: boolean) => boolean
  commitGrant: (key: Grant) => boolean
  commitExperience: (draft: ExperienceDraft) => boolean
}) {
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

      </section>

      <IdentityEditor character={character} {...editor} />

      <section className="xp-panel" aria-label="Experiencia">
        <h2>Experiencia</h2>
        <dl>{counters.map(key => <div key={key}>
          <dt>{xp[key]}</dt><dd>{character.progression[key]}</dd>
        </div>)}</dl>
        <p>El total recoge la XP consolidada. Solo puedes gastar la disponible.
          Ética, mentalidad y estilo tienen reservas propias de hasta 10 XP como regla general (VLatest).</p>
        <SheetEditor<Grant> character={character} ready={editor.ready} commit={commitGrant}
          title="Registrar XP de personalidad" operation="Concesión de XP" first="ethicsXp"
          hint="Elige una acción compatible ya reconocida en mesa. Solo se registra para este personaje."
          start={() => ''} prepare={prepareGrant} render={GrantFields} />
        <SheetEditor<Purchase> character={character} ready={editor.ready} commit={commitPurchase}
          title="Gastar XP en mejoras" operation="Comprar un punto" first="purchase"
          hint="Se descuenta solo de la XP disponible."
          start={() => null} prepare={preparePurchase} render={PurchaseFields} />
        <SheetEditor character={character} ready={editor.ready} commit={commitExperience}
          title="Corregir experiencia" first="totalXp" start={startExperience} prepare={prepareExperience}
          hint="Escribe los saldos finales. Solo cambian los campos editados. Puedes usar coma o punto."
          render={ExperienceFields} />
        <p>La consolidación de reservas al terminar la partida es manual.</p>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Atributos y habilidades</h2>
        </div>

        <AttributeEditor character={character} ready={editor.ready} commit={commitAttributes} />
        <div className="sheet-stats">
          {statKeys.map(key => <span key={key}>{stats[key]} <strong>{values[key]}</strong></span>)}
        </div>
        <CombatDetail character={character} stats={values} />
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

function ExperienceFields({ draft, setDraft, field }: Controls<ExperienceDraft>) {
  return <div className="identity-grid">{counters.map(key =>
    field(key, xp[key], draft[key], text => setDraft({ ...draft, [key]: text }))
  )}</div>
}

function GrantFields({ character, draft, setDraft }: Controls<Grant>) {
  return <div className="xp-options">{destinations.map(key => {
    const { trait, amount } = award(character, key)
    const error = prepareGrant(character, key).errors[key]
    return <div key={key}>
      <button id={'edit-' + key} aria-pressed={draft === key} aria-disabled={!!error}
        aria-describedby={error ? 'reason-' + key : undefined} onClick={() => !error && setDraft(key)}>
        {xp[key]} · {trait} · Saldo {character.progression[key]} {amount && ' (+' + amount + ')'}
      </button>
      {error && <p className="identity-error" id={'reason-' + key}>{error}</p>}
    </div>
  })}</div>
}

function PurchaseFields({ character, draft, setDraft }: Controls<Purchase>) {
  const { differences, errors, available } = preparePurchase(character, draft)
  return <>
    <label htmlFor="edit-purchase">Mejora · {available} XP disponibles</label>
    <select id="edit-purchase" value={JSON.stringify(draft)} aria-invalid={!!errors.purchase}
      aria-describedby="purchase-summary" onChange={event => setDraft(JSON.parse(event.target.value))}>
      <option value="null">Elige un atributo o habilidad</option>
      {keys.map(key => {
        const { value, skills } = character.attributes[key]
        return <optgroup key={key} label={labels[key]}>
          <option value={JSON.stringify({ kind: 'attribute', key })}>{labels[key]} · {value}</option>
          {skills.map((s, index) => <option key={index}
            value={JSON.stringify({ kind: 'skill', key, index, id: s.id })}>
            {labels[key]} · {index + 1}. {s.name} · {s.value}
          </option>)}
        </optgroup>
      })}
    </select>
    <div role="status" id="purchase-summary">
      {differences.map((text, i) => <p key={i}>{text}</p>)}
      {errors.purchase && <p className="identity-error">{errors.purchase}</p>}
    </div>
  </>
}
