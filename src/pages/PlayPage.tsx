import CombatDetail from '../components/CombatDetail'
import type { CommitResource } from '../features/character/resources'
import { equipmentView, twoHands } from '../domain/uroboros/objects'
import type { Dispatch } from 'react'
import type { CharacterAction } from '../features/character/character-actions'
import ResourceCard from '../components/ResourceCard'
import CombatCard from '../components/CombatCard'
import WeaponCard from '../components/WeaponCard'

import type { Character } from '../domain/uroboros/character'

import { calculateCharacterStats } from '../domain/uroboros/rules/character-stats'

interface PlayPageProps {
  ready: boolean
  editor: (key: 'health' | 'mana') => CommitResource
  character: Character
  dispatch: Dispatch<CharacterAction>
}

function PlayPage({
  character,
  dispatch, ready, editor,
}: PlayPageProps) {
  const equipment = equipmentView(character)
  const stats = calculateCharacterStats(character)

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
            ready={ready}
            commit={editor('health')}
            current={character.resources.health.current}
            maximum={stats.maxHealth}
            icon="♥"
            onChange={value => dispatch({
              type: 'SET_HEALTH',
              value,
            })}
          />

          <ResourceCard
            title="Maná"
            ready={ready}
            commit={editor('mana')}
            current={character.resources.mana.current}
            maximum={stats.maxMana}
            icon="◆"
            onChange={value => dispatch({
              type: 'SET_MANA',
              value,
            })}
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
        <CombatDetail character={character} stats={stats} />
      </section>

      <section className="dashboard-section">
        <div className="section-heading">
          <h2>Armas</h2>
        </div>

        <div className="weapons-grid">
          {equipment.mainHand && (
            <WeaponCard character={character}
              weapon={equipment.mainHand}
              slot={twoHands(character) ? "Ambas manos" : "Principal"}
            />
          )}

          {equipment.secondaryHand && (
            <WeaponCard character={character}
              weapon={equipment.secondaryHand}
              slot="Secundaria"
            />
          )}
        </div>
      </section>
    </>
  )
}

export default PlayPage