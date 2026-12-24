export type ValidationErrorCode =
  | 'MISSING_PROPERTY'
  | 'INVALID_TYPE'
  | 'NON_FINITE_NUMBER'
  | 'INVALID_IDENTIFIER'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_REVISION'
  | 'UNSUPPORTED_SCHEMA_VERSION'
  | 'UNKNOWN_PROPERTY'
  | 'INVALID_STRUCTURE'

export interface ValidationIssue {
  path: string
  code: ValidationErrorCode
  message: string
}

export type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false; errors: ValidationIssue[] }
