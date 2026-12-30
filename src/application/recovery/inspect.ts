export type RowState = 'available' | 'trash' | 'retired' | 'invalid' | 'future' | 'conflict'
export type Selection = 'none' | 'invalid' | 'missing' | RowState

export interface Inventory {
  status: 'complete'
  available: { id: string, revision: number }[]
  counts: Record<RowState, number>
  configurationErrors: number
  firstInstall: 'absent' | 'pending' | 'done' | 'invalid'
  selection: Selection
}

export type Inspection = Inventory
  | { status: 'incomplete', reason: 'missing' | 'read' | 'budget' }
  | { status: 'blocked', reason: 'blocked' | 'timeout' }
  | { status: 'incompatible', reason: 'legacy' | 'newer' | 'structure' }

export interface RecoveryPort {
  inspect(): Promise<Inspection>
}
