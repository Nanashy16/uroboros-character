import ResourceCard from '../components/ResourceCard'
import CombatCard from '../components/CombatCard'
import WeaponCard from '../components/WeaponCard'

import { wololo } from '../fixtures/wololo'
import { wololoRuleModifiers } from '../fixtures/wololo-modifiers'

import { calculateCharacterStats } from '../domain/uroboros/rules/character-stats'

interface PlayPageProps {
  currentHealth: number
  currentMana: number

  onHealthChange: (value: number) => void
  onManaChange: (value: number) => void
}

function PlayPage({
  currentHealth,
  currentMana,
  onHealthChange,
  onManaChange,
}: PlayPageProps) {
  const stats = calculateCharacterStats(
    wololo,
    wololoRuleModifiers,
  )

  return (
    <>
      <section className="character-header">
        <div>
          <span className="eyebrow">
            Personaje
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
            <span>XP disponible</span>

            <strong>
              {wololo.progression.availableXp}
            </strong>
          </div>

          <div>
            <span>Dinero</span>

            <strong>
              {wololo.money.toLocaleString('es-ES', {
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
            wololo.combat.physicalProtection
          }
        />
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Armas</h2>
        </div>

        <div className="weapons-grid">
          {wololo.equipment.mainHand && (
            <WeaponCard
              weapon={wololo.equipment.mainHand}
              slot="Principal"
            />
          )}

          {wololo.equipment.secondaryHand && (
            <WeaponCard
              weapon={wololo.equipment.secondaryHand}
              slot="Secundaria"
            />
          )}
        </div>
      </section>
    </>
  )
}

export default PlayPage