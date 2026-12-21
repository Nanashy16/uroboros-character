import ResourceCard from '../components/ResourceCard'
import CombatCard from '../components/CombatCard'
import WeaponCard from '../components/WeaponCard'

import type { Character } from '../domain/uroboros/character'

import { calculateCharacterStats, type CharacterRuleModifiers } from '../domain/uroboros/rules/character-stats'

interface PlayPageProps {
  character: Character
  modifiers: CharacterRuleModifiers
  currentHealth: number
  currentMana: number

  onHealthChange: (value: number) => void
  onManaChange: (value: number) => void
}

function PlayPage({
  character,
  modifiers,
  currentHealth,
  currentMana,
  onHealthChange,
  onManaChange,
}: PlayPageProps) {
  const stats = calculateCharacterStats(
    character,
    modifiers,
  )

  return (
    <>
      <section className="character-header">
        <div>
          <span className="eyebrow">
            Personaje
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
            <span>XP disponible</span>

            <strong>
              {character.progression.availableXp}
            </strong>
          </div>

          <div>
            <span>Dinero</span>

            <strong>
              {character.money.toLocaleString('es-ES', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{' '}
              MC
            </strong>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Recursos</h2>
        </div>

        <div className="resource-grid">
          <ResourceCard
            title="Vida"
            current={currentHealth}
            maximum={stats.maxHealth}
            icon="♥"
            onChange={onHealthChange}
          />

          <ResourceCard
            title="Maná"
            current={currentMana}
            maximum={stats.maxMana}
            icon="◆"
            onChange={onManaChange}
          />
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Combate</h2>
        </div>

        <CombatCard
          initiative={stats.initiative}
          dodge={stats.dodge}
          penalty={stats.penalty}
          physicalProtection={
            character.combat.physicalProtection
          }
        />
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Armas</h2>
        </div>

        <div className="weapons-grid">
          {character.equipment.mainHand && (
            <WeaponCard
              weapon={character.equipment.mainHand}
              slot="Principal"
            />
          )}

          {character.equipment.secondaryHand && (
            <WeaponCard
              weapon={character.equipment.secondaryHand}
              slot="Secundaria"
            />
          )}
        </div>
      </section>
    </>
  )
}

export default PlayPage