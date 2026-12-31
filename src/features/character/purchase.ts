import type { Character } from '../../domain/uroboros/character'
import { parseDecimal } from '../../application/creation/editor.ts'
import { keys, labels, prepareAttributes, startAttributes } from './attributes.ts'
import { variation } from './experience.ts'

type Key = keyof typeof labels
export type Purchase = { key: Key; kind: 'attribute' } |
  { key: Key; kind: 'skill'; index: number; id: string } | null

export function preparePurchase(base: Character, target: Purchase, accepted = false) {
  const available = base.progression.availableXp
  const errors: Record<string, string> = {}
  const differences: string[] = []
  const warnings: string[] = []
  const adjustments: string[] = []
  const result = { characterId: base.id, target, available, candidate: base, errors,
    differences, warnings, adjustments }
  function reject(status: 'missing' | 'unsupported' | 'incompatible' | 'manual' | 'limit' | 'insufficient', message: string) {
    errors.purchase = message
    return { ...result, status, canReview: false }
  }
  if (!target) return { ...result, status: 'empty' }
  const { key } = target
  if (!keys.includes(key)) return reject('missing', 'El atributo no existe.')
  if (target.kind !== 'attribute' && target.kind !== 'skill')
    return reject('unsupported', 'Esta mejora no tiene una regla acreditada.')
  const attribute = base.attributes[key]
  const skill = target.kind === 'skill' ? attribute.skills[target.index] : undefined
  if (target.kind === 'skill' && (!Number.isInteger(target.index) || !skill || skill.id !== target.id))
    return reject('missing', 'La habilidad ya no existe en este atributo.')
  const current = skill ? skill.value : attribute.value
  const next = current + 1
  const values = keys.map(k => base.attributes[k].value)
  if (!Number.isFinite(available) || !Number.isSafeInteger(next) || !Number.isSafeInteger(current) ||
      !(skill ? [attribute.value] : values).every(Number.isSafeInteger))
    return reject('incompatible', 'Revisa los valores fraccionarios o fuera de precisión antes de mejorar.')
  if (skill && (current < 0 || !skill.name.trim() || !skill.id.trim()))
    return reject('manual', 'Habilidad excepcional. Revisa sus datos con el máster.')
  const draft = startAttributes(base)
  let cost = 5
  let limitExceeded: boolean
  if (target.kind === 'skill') {
    const limit = 2 * attribute.value
    if (!Number.isSafeInteger(limit)) return reject('incompatible', 'El límite excede la precisión disponible.')
    if (current > limit) return reject('manual', 'La habilidad ya supera el máximo. Consulta al máster.')
    limitExceeded = next > limit
    differences.push(labels[key] + ' · Máximo de habilidad ' + limit)
    draft[key].skills[target.index].value = String(next)
  } else {
    // Resolución A. El mejor de los otros cinco da diferencia cero en empate.
    const other = Math.max(...keys.filter(k => k !== key).map(k => base.attributes[k].value))
    const gap = Math.max(0, current - other)
    cost = 20 + 5 * gap
    if (!Number.isSafeInteger(cost)) return reject('incompatible', 'Coste fuera de precisión.')
    const before = Math.max(...values) - Math.min(...values)
    values[keys.indexOf(key)] = next
    const spread = Math.max(...values) - Math.min(...values)
    if (before > 5 && spread > 5) return reject('manual', 'La diferencia ya supera cinco puntos. Consulta al máster.')
    limitExceeded = spread > 5
    differences.push('Diferencia entre atributos · ' + spread + ' de 5 permitidos')
    if (gap) differences.push('Especialización · 20 XP + ' + gap + ' × 5 XP')
    draft[key].value = String(next)
  }
  const quote = { current, next, increment: 1, cost }
  differences.push('Coste · ' + cost + ' XP')
  if (limitExceeded || available < cost) {
    differences.unshift((skill?.name ?? labels[key]) + ' · ' + current + ' → ' + next)
    return { ...quote, ...reject(limitExceeded ? 'limit' : 'insufficient',
      limitExceeded ? 'La mejora superaría el límite permitido.' : 'XP disponible insuficiente.') }
  }
  const remaining = parseDecimal(variation(cost, available))
  if (remaining === undefined) return reject('incompatible', 'El descuento perdería precisión.')
  const change = prepareAttributes(base, draft, accepted)
  if (Object.keys(change.errors).length)
    return reject('incompatible', Object.values(change.errors).join(' '))
  differences.unshift(...change.differences)
  differences.push('XP disponible · ' + available + ' → ' + remaining)
  warnings.push(...change.warnings)
  adjustments.push(...change.adjustments)
  const pending = adjustments.length > 0 && !accepted
  return { ...result, ...quote, remaining, status: pending ? 'consent' : 'available',
    candidate: pending ? base : { ...change.candidate,
      progression: { ...base.progression, availableXp: remaining } } }
}
