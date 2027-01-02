import type { ValidationErrorCode, ValidationIssue, ValidationResult } from './validation-types'

type Check = (value: unknown, path: string, issues: ValidationIssue[]) => void
export type Validator<T> = Check & { readonly type?: T }

// Cada propiedad del dominio debe figurar en el esquema, incluidas las opcionales.
export type Fields<T> = {
  [K in keyof T]-?: Record<never, never> extends Pick<T, K>
    ? { optional: Validator<NonNullable<T[K]>> }
    : Validator<T[K]>
}

export function check<T>(
  accepts: (value: unknown) => boolean, code: ValidationErrorCode, message: string,
): Validator<T> {
  return (value, path, issues) => {
    if (!accepts(value)) issues.push({ path, code, message })
  }
}

export const string = check<string>(v => typeof v === 'string', 'INVALID_TYPE', 'Se esperaba texto.')
export const number: Validator<number> = (value, path, issues) => {
  if (typeof value !== 'number') {
    issues.push({ path, code: 'INVALID_TYPE', message: 'Se esperaba un número.' })
  } else if (!Number.isFinite(value)) {
    issues.push({ path, code: 'NON_FINITE_NUMBER', message: 'Se esperaba un número finito.' })
  }
}

function invalid(path: string, issues: ValidationIssue[]) {
  issues.push({ path, code: 'INVALID_STRUCTURE', message: 'Estructura incompatible con datos planos.' })
}

// Leer descriptores evita ejecutar getters o aceptar propiedades heredadas.
function field(target: object, key: string, path: string, issues: ValidationIssue[], validate: Check) {
  const descriptor = Object.getOwnPropertyDescriptor(target, key)
  if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
    invalid(path, issues)
  } else {
    validate(descriptor.value, path, issues)
  }
}

export function object<T extends object>(fields: NoInfer<Fields<T>>): Validator<T> {
  return (value, path, issues) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      issues.push({ path, code: 'INVALID_TYPE', message: 'Se esperaba un objeto.' })
      return
    }
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) return invalid(path, issues)
    const child = (key: string) => path ? path + '.' + key : key
    for (const key of Reflect.ownKeys(value)) {
      if (!Object.hasOwn(fields, key)) {
        issues.push({ path: child(String(key)), code: 'UNKNOWN_PROPERTY', message: 'Propiedad desconocida.' })
      }
    }
    for (const key in fields) {
      if (!Object.hasOwn(fields, key)) continue
      const rule = fields[key]
      if (Object.hasOwn(value, key)) {
        field(value, key, child(key), issues, typeof rule === 'function' ? rule : rule.optional)
      } else if (typeof rule === 'function') {
        issues.push({ path: child(key), code: 'MISSING_PROPERTY', message: 'Falta una propiedad obligatoria.' })
      }
    }
  }
}

export function array<T>(element: Validator<T>): Validator<T[]> {
  return (value, path, issues) => {
    if (!Array.isArray(value)) {
      issues.push({ path, code: 'INVALID_TYPE', message: 'Se esperaba una lista.' })
      return
    }
    const keys = Reflect.ownKeys(value)
    if (keys.length !== value.length + 1) return invalid(path, issues)
    for (let i = 0; i < value.length; i++) {
      if (keys[i] !== String(i)) return invalid(path, issues)
      field(value, String(i), path + '[' + i + ']', issues, element)
    }
  }
}

export function validate<T>(input: unknown, rule: Validator<T>): ValidationResult<T> {
  const errors: ValidationIssue[] = []
  rule(input, '', errors)
  return errors.length ? { valid: false, errors } : { valid: true, value: input as T }
}
