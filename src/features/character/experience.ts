import type { Character } from '../../domain/uroboros/character'
import { parseDecimal, xp } from '../../application/creation/editor.ts'

export const counters = Object.keys(xp) as (keyof typeof xp)[]
export type ExperienceDraft = Record<keyof typeof xp, string>

export function startExperience(base: Character) {
  return Object.fromEntries(counters.map(key => [key, String(base.progression[key])])) as ExperienceDraft
}

// Restar las representaciones decimales persistibles evita mostrar residuos binarios.
// También admite saldos históricos escritos en notación científica.
export function variation(before: number, after: number) {
  function parts(value: number) {
    const [mantissa, exponent = '0'] = String(value).split('e')
    const [whole, fraction = ''] = mantissa.split('.')
    return { digits: BigInt(whole + fraction), scale: fraction.length - Number(exponent) }
  }
  const a = parts(before)
  const b = parts(after)
  const scale = Math.max(0, a.scale, b.scale)
  const align = (n: typeof a) => n.digits * 10n ** BigInt(scale - n.scale)
  const delta = align(b) - align(a)
  const digits = String(delta < 0n ? -delta : delta).padStart(scale + 1, '0')
  const decimal = scale ? (digits.slice(0, -scale) + '.' + digits.slice(-scale)).replace(/0+$/, '').replace(/\.$/, '') : digits
  return (delta < 0n ? '−' : '+') + decimal
}

export function prepareExperience(base: Character, draft: ExperienceDraft) {
  const progression = { ...base.progression }
  const errors: Record<string, string> = {}
  const differences: string[] = []
  const warnings: string[] = []
  for (const key of counters) {
    const old = progression[key]
    const raw = draft[key].trim()
    if (raw === String(old)) continue
    const value = parseDecimal(raw)
    if (value === undefined) {
      errors[key] = xp[key] + (raw
        ? ' · Introduce un número finito sin pérdida de precisión, por ejemplo -2,5.'
        : ' · Introduce un saldo. Para dejarlo a cero escribe 0.')
    } else if (value !== old) {
      progression[key] = value
      differences.push(xp[key] + ' · ' + old + ' → ' + value + ' (' + variation(old, value) + ')')
      if (key !== 'totalXp' && key !== 'availableXp' && value !== 0)
        warnings.push(xp[key] + ' · Revisa con el máster el límite aplicable.')
    }
  }
  const valid = !Object.keys(errors).length && differences.length > 0
  return { errors, differences, warnings, candidate: valid ? { ...base, progression } : base }
}

// VLatest, Personalidad. El jugador comprueba el suceso y la compatibilidad en mesa.
const awards = {
  ethicsXp: { Bueno: 2, Neutral: 1, Malvado: 2 },
  mentalityXp: { Legal: 2, Neutral: 1, Caótica: 2 },
  styleXp: { Habilidades: 2, Mixto: 1, Combate: 2 },
}
export type Destination = keyof typeof awards
export type Grant = Destination | ''
export const destinations = Object.keys(awards) as Destination[]

export function award(base: Character, key: Destination) {
  const trait = base.identity[({ ethicsXp: 'ethics', mentalityXp: 'mentality', styleXp: 'style' } as const)[key]]
  const amount = Object.entries(awards[key]).find(([name]) =>
    name.toLowerCase() === trait.trim().toLowerCase())?.[1]
  return { trait, amount }
}

export function prepareGrant(base: Character, key: Grant) {
  const errors: Record<string, string> = {}
  const unchanged = { candidate: base, differences: [], warnings: [], errors }
  if (!key || !destinations.includes(key)) return unchanged
  const { amount, trait } = award(base, key)
  const old = base.progression[key]
  const value = amount && old >= 0 && old <= 10 ? parseDecimal(variation(-old, amount)) : undefined
  if (!amount) errors[key] = 'Personalidad sin recompensa acreditada.'
  else if (old < 0 || old > 10) errors[key] = 'Saldo excepcional. Consulta al máster antes de modificarlo.'
  else if (value === undefined) errors[key] = 'El resultado perdería precisión.'
  else if (value > 10) errors[key] = 'Supera el límite general de 10 XP. No se ha aplicado ni recortado la concesión.'
  else return {
    errors, warnings: [],
    differences: [xp[key] + ' · ' + trait + ' · ' + old + ' → ' + value + ' (+' + amount + ')'],
    candidate: { ...base, progression: { ...base.progression, [key]: value } },
  }
  return unchanged
}
