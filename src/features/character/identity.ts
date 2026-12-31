import type { Character, CharacterIdentity, CharacterTrait } from '../../domain/uroboros/character'

export const labels = {
  name: 'Nombre', race: 'Raza', ethics: 'Ética', mentality: 'Mentalidad',
  style: 'Estilo', biography: 'Biografía (opcional)',
}
export const fields = Object.keys(labels) as (keyof CharacterIdentity)[]
export type IdentityDraft = {
  identity: CharacterIdentity
  traits: { original: number | null; trait: CharacterTrait }[]
}

export function startIdentity(base: Character): IdentityDraft {
  return {
    identity: { ...base.identity },
    traits: base.racialTraits.map((trait, original) => ({ original, trait: { ...trait } })),
  }
}

export function prepareIdentity(base: Character, draft: IdentityDraft) {
  const identity = { ...base.identity }
  const errors: Record<string, string> = {}
  const differences: string[] = []
  const warnings: string[] = []
  for (const key of fields) {
    const before = identity[key] ?? ''
    const after = draft.identity[key] ?? ''
    if (before === after) continue
    if (key !== 'biography' && !after.trim()) errors[key] = labels[key] + ' es obligatorio.'
    if (key === 'biography' && !after) delete identity.biography
    else identity[key] = after
    differences.push(labels[key] + ': «' + before + '» → «' + after + '»')
    if (key === 'race') warnings.push('Revisa los rasgos de la nueva raza. No se asignan ni se retiran automáticamente.')
  }
  if (identity.ethics !== base.identity.ethics || identity.mentality !== base.identity.mentality ||
      identity.style !== base.identity.style) warnings.push('Revisa la personalidad con el GM. Los contadores de XP se mantienen.')

  // V1 no contiene referencias estructuradas a rasgos. No interpretar texto libre como enlaces.
  const retained = new Set<number>()
  const ids = new Set(base.racialTraits.map(t => t.id))
  const racialTraits = draft.traits.map(({ original, trait }, i) => {
    const old = original === null ? undefined : base.racialTraits[original]
    const path = 'trait-' + i
    if (original !== null) {
      if (!old || old.id !== trait.id || retained.has(original)) errors[path + '-name'] = 'Referencia de rasgo inválida.'
      retained.add(original)
    } else {
      if (!trait.id.trim() || ids.has(trait.id)) errors[path + '-name'] = 'Identificador de rasgo inválido o repetido.'
      ids.add(trait.id)
    }
    const { id, name, description } = trait
    if (old && old.name === name && old.description === description) return old
    if (!name.trim()) errors[path + '-name'] = 'Escribe el nombre del rasgo ' + (i + 1) + '.'
    if (!description.trim()) errors[path + '-description'] = 'Describe el rasgo ' + (i + 1) + '.'
    const prefix = old ? 'Modificar «' + old.name + ' · ' + old.description + '» → ' : 'Añadir '
    differences.push(prefix + '«' + name + ' · ' + description + '»')
    return { id, name, description }
  })
  base.racialTraits.forEach((t, i) => {
    if (!retained.has(i)) differences.push('Retirar «' + t.name + ' · ' + t.description + '»')
  })
  const candidate = Object.keys(errors).length || !differences.length ? base : { ...base, identity, racialTraits }
  return { candidate, errors, differences, warnings }
}
