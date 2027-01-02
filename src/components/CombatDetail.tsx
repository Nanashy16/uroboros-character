import type { Character } from '../domain/uroboros/character'
import type { CalculatedCharacterStats } from '../domain/uroboros/rules/character-stats'

import ProtectionSummary from './ProtectionSummary'

export default function CombatDetail({ character, stats: s }: {
  character: Character
  stats: CalculatedCharacterStats
}) {
  const m = character.ruleModifiers ?? {}
  const { resources } = character
  return <details className="combat-detail">
    <summary>Cómo se calculan los valores de combate</summary>
    <p>Penalización aplicada a iniciativa y esquiva: {s.penalty}</p>
    {s.penalty<0 && <p>Penalización histórica inferior al mínimo 0. Se conserva sin corregir.</p>}
    <div className="resource-grid">
      <p><strong>Vida · {resources.health.current} / {s.maxHealth}</strong><br />
        Base {s.baseMaxHealth} · Bono {m.maxHealthBonus ?? 0} · Reducción {m.maxHealthReduction ?? 0} ·
        Multiplicador ×{m.maxHealthMultiplier ?? 1} · Máximo {s.maxHealth}</p>
      <p><strong>Maná · {resources.mana.current} / {s.maxMana}</strong><br />
        Base {s.baseMaxMana} · Bono {m.maxManaBonus ?? 0} · Reducción {m.maxManaReduction ?? 0} ·
        Multiplicador ×{m.maxManaMultiplier ?? 1} · Máximo {s.maxMana}</p>
      <p><strong>Iniciativa · {s.initiative}</strong><br />
        Base {s.baseInitiative} · Bono {m.initiativeBonus ?? 0} · Reducción {m.initiativeReduction ?? 0}</p>
      <p><strong>Esquiva · {s.dodge}</strong><br />
        Base redondeada hacia abajo {s.baseDodge} · Bono de equipo {m.dodgeEquipmentBonus ?? 0} ·
        Bono temporal {m.dodgeTemporaryBonus ?? 0} · Reducción {m.dodgeReduction ?? 0}</p>
    </div>
    <ProtectionSummary character={character}/>
  </details>
}
