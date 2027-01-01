export const modes = ['Perder', 'Recuperar', 'Fijar actual'] as const
export type Mode = typeof modes[number]
export type CommitResource = (mode: Mode, input: string) => boolean

// Escala común para toda representación decimal canónica de Number, incluidos subnormales.
function units(decimal: string) {
  const [mantissa, exponent = '0'] = decimal.split('e')
  const [whole, fraction = ''] = mantissa.split('.')
  return BigInt(whole + fraction) * 10n ** BigInt(324 + Number(exponent) - fraction.length)
}

function exact(value: bigint) {
  const result = Number(value + 'e-324')
  if (Math.abs(result) <= Number.MAX_SAFE_INTEGER && units(String(result)) === value) return result
}

export function previewResource(current: number, maximum: number, mode: Mode, input: string) {
  const decimal = input.trim().replace(',', '.')
  if (!modes.includes(mode) || !/^\d+(\.\d+)?$/.test(decimal))
    return { error: 'Escribe una cantidad sin signo, con una sola coma o punto decimal.' }
  if (![current, maximum].every(Number.isFinite) || current < 0 || current > maximum)
    return { error: 'El valor actual o el máximo es incompatible. Revisa la ficha.' }

  const precision = { error: 'La cantidad o el resultado excede la precisión disponible.' }
  const normalized = decimal.replace(/^0+(?=\d)/, '').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
  if (normalized.length > 342 || (normalized.split('.')[1]?.length ?? 0) > 324) return precision
  const amount = units(normalized)
  if (exact(amount) === undefined) return precision
  if (!amount && mode !== 'Fijar actual') return { error: 'Introduce una cantidad mayor que cero.' }

  const base = units(String(current))
  const limit = units(String(maximum))
  const target = mode === 'Fijar actual' ? amount : mode === 'Perder' ? base - amount : base + amount
  const bounded = target < 0n ? 0n : target > limit ? limit : target
  const result = exact(bounded)
  const delta = exact(bounded - base)
  if (result === undefined || delta === undefined) return precision
  return { result, delta }
}
