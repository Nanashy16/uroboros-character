import type { Character } from '../../domain/uroboros/character'
import { calculateCharacterStats } from '../../domain/uroboros/rules/character-stats.ts'

export const labels = {
  strength: 'Fuerza', dexterity: 'Destreza', vitality: 'Vitalidad',
  intelligence: 'Inteligencia', wisdom: 'Sabiduría', energy: 'Energía',
}
export const keys = Object.keys(labels) as (keyof typeof labels)[]
export const stats = {
  maxHealth: 'PV máximos', maxMana: 'PM máximos', initiative: 'Iniciativa', dodge: 'Esquiva',
} as const
export const statKeys = Object.keys(stats) as (keyof typeof stats)[]
type Row = { original: number | null; id: string; name: string; value: string }
export type AttributeDraft = Record<keyof typeof labels, { value: string; skills: Row[] }>

export function startAttributes(base: Character): AttributeDraft {
  return Object.fromEntries(keys.map(key => {
    const { value, skills } = base.attributes[key]
    return [key, { value: String(value), skills: skills.map((s, original) =>
      ({ ...s, original, value: String(s.value) })) }]
  })) as AttributeDraft
}

function delta(a: number, b: number) {
  const change = Number((b - a).toPrecision(12))
  return a + ' → ' + b + (Number.isFinite(change) ? ' (' + (change > 0 ? '+' : '') + change + ')' : '')
}

export function prepareAttributes(base: Character, draft: AttributeDraft, accepted = false) {
  const errors: Record<string, string> = {}
  const differences: string[] = []
  const warnings: string[] = []
  const adjustments: string[] = []
  const attributes = { ...base.attributes }
  const ids = new Set(keys.flatMap(k => attributes[k].skills.map(s => s.id)))

  function parse(path: string, raw: string, old?: number) {
    if (old !== undefined && raw === String(old)) return old
    const text = raw.trim().replace(',', '.')
    const n = Number(text)
    if (!text) errors[path] = 'Introduce un valor. El cero es válido.'
    else if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ||
      !Number.isFinite(n) || (n === 0 && /[1-9]/.test(text.split(/e/i)[0]))) {
      errors[path] = 'Escribe un número válido y representable.'
    }
    return errors[path] ? old ?? 0 : n
  }

  for (const key of keys) {
    const before = base.attributes[key]
    const label = labels[key]
    const value = parse(key, draft[key].value, before.value)
    if (value !== before.value) differences.push(label + ' · ' + delta(before.value, value))
    const retained = new Set<number>()
    const skills = draft[key].skills.map(({ original, id, name, value: raw }, index) => {
      const path = key + '-' + index
      const old = original === null ? undefined : before.skills[original]
      if (original === null) {
        if (!id.trim() || ids.has(id)) errors[path + '-name'] = 'Identificador repetido. Retira y vuelve a añadir la habilidad.'
        ids.add(id)
      } else {
        if (!old || old.id !== id || retained.has(original)) errors[path + '-name'] = 'Referencia de habilidad inválida.'
        retained.add(original)
      }
      if (old?.name !== name && !name.trim()) errors[path + '-name'] = 'Escribe el nombre de la habilidad.'
      const score = parse(path + '-value', raw, old?.value)
      const changed = !old || old.name !== name || old.value !== score
      if (changed) differences.push(label + ' · ' + (old ?
        (old.name === name ? name : old.name + ' → ' + name) + ' · ' + delta(old.value, score) :
        'Añadir ' + name + ' (' + score + ')'))
      if ((changed || value !== before.value) && score > 2 * value)
        warnings.push(label + ' · ' + name + ' supera el doble del atributo (referencia provisional V1.1). Revisa la excepción con el GM.')
      return old && !changed ? old : { id, name, value: score }
    })
    // V1 no tiene vínculos estructurados a habilidades. El texto libre no es una referencia.
    before.skills.forEach((s, i) => {
      if (!retained.has(i)) differences.push(label + ' · Retirar ' + s.name + ' (' + s.value + ')')
    })
    attributes[key] = { ...before, value, skills }
  }

  const next = { ...base, attributes, resources: { ...base.resources } }
  const previous = calculateCharacterStats(base)
  const current = calculateCharacterStats(next)
  if (keys.some(k => attributes[k].value !== base.attributes[k].value)) {
    const values = keys.map(k => attributes[k].value)
    if (Math.max(...values) - Math.min(...values) > 5)
      warnings.push('La diferencia entre atributos supera 5 (referencia provisional V1.1). Revisa la excepción con el GM.')
    if (!Object.values(current).every(Number.isFinite))
      errors[keys.find(k => attributes[k].value !== base.attributes[k].value)!] = 'El cálculo excede la precisión disponible. Revisa los atributos.'
    for (const key of statKeys) {
      if (current[key] !== previous[key]) differences.push(stats[key] + ' · ' + delta(previous[key], current[key]))
    }
    for (const key of ['initiative', 'dodge'] as const) {
      if (current[key] !== previous[key]) next.combat = { ...next.combat, [key]: current[key] }
    }
    for (const key of ['health', 'mana'] as const) {
      const max = key === 'health' ? 'maxHealth' : 'maxMana'
      const resource = base.resources[key]
      if (current[max] !== previous[max]) next.resources[key] = { ...resource, maximum: current[max] }
      if (current[max] < previous[max] && resource.current > current[max]) {
        adjustments.push((key === 'health' ? 'PV' : 'PM') + ' actuales · ' + delta(resource.current, current[max]))
        next.resources[key] = { ...next.resources[key], current: current[max] }
      }
    }
  }
  const blocked = Object.keys(errors).length || !differences.length || (adjustments.length && !accepted)
  return { candidate: blocked ? base : next, errors, differences, warnings, adjustments }
}
