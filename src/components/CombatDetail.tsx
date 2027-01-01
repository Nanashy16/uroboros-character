import type { Character } from '../domain/uroboros/character'
import type { CalculatedCharacterStats } from '../domain/uroboros/rules/character-stats'

const elements = {
  fire: 'Fuego', water: 'Agua', light: 'Luz', arcane: 'Arcano',
  earth: 'Tierra', wind: 'Viento', darkness: 'Oscuridad',
}

export default function CombatDetail({ character, stats: s }: {
  character: Character
  stats: CalculatedCharacterStats
}) {
  const m = character.ruleModifiers ?? {}
  const { resources, combat } = character
  return <details className="combat-detail">
    <summary>Cómo se calculan los valores de combate</summary>
    <p>Penalización aplicada a iniciativa y esquiva: {s.penalty}</p>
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
    <p><strong>Protecciones manuales</strong> · Física {combat.physicalProtection}</p>
    <p>Mágicas · {(Object.keys(elements) as (keyof typeof elements)[]).map(key =>
      elements[key] + ' ' + combat.magicalProtection[key]).join(' · ')}</p>
  </details>
}
