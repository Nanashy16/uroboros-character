import type { ValidationIssue } from './validation/validation-types'

export type RepositoryError =
  | { code: 'INVALID_DATA'; errors: ValidationIssue[] }
  | { code: 'NOT_FOUND' | 'DUPLICATE_ID' | 'INVALID_STATE'; id: string }
  | { code: 'REVISION_CONFLICT'; id: string; expected: number; actual: number }
  | { code: 'STORAGE_ERROR'; cause: unknown }
