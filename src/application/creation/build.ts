import type { CharacterV1 as Character } from '../../domain/uroboros/character'
import { calculateCharacterStats } from '../../domain/uroboros/rules/character-stats.ts'
import { talentsCatalog } from '../../domain/uroboros/catalog/talents.ts'
import { masteryCatalog } from '../../domain/uroboros/catalog/masteries.ts'
import { korPsalms } from '../../domain/uroboros/kor-psalms.ts'
import { validateCharacter } from '../persistence/validation/validate-character.ts'
import type { ValidationIssue } from '../persistence/validation/validation-types'
import type { CharacterDraft } from './draft'

export interface DraftIssue {
  path: string
  code: string
  message: string
  severity: 'error' | 'warning'
  kind: 'structure' | 'functional' | 'normative' | 'compatibility'
}

export type BuildResult =
  | { ok: false; issues: DraftIssue[] }
  | { ok: true; issues: DraftIssue[]; character: Character }

function structural(errors: ValidationIssue[]): BuildResult {
  return { ok: false, issues: errors.map(error => ({ ...error, severity: 'error', kind: 'structure' })) }
}

function canonical(id: string) {
  return id === 'devocion-deidad' ? 'devocion-a-deidad' : id
}

const catalogs = {
  talents: talentsCatalog,
  miracles: [...korPsalms, ...korPsalms.flatMap(psalm => psalm.miracles)],
  masteries: masteryCatalog,
}

function checkFields(c: Character, issues: DraftIssue[]) {
  function error(path: string, code: string, message: string) {
    issues.push({ path, code, message, severity: 'error', kind: 'functional' })
  }
  function required(path: string, value: string) {
    if (!value.trim()) error(path, 'BLANK', 'Escribe un valor que no esté en blanco.')
  }
  function collection(path: string, items: { id: string; name: string }[]) {
    const ids = new Set<string>()
    items.forEach(({ id, name }, index) => {
      const field = path + '[' + index + ']'
      required(field + '.name', name)
      required(field + '.id', id)
      const key = path === 'talents' ? canonical(id) : id
      if (ids.has(key)) error(field + '.id', 'DUPLICATE_ID', 'Ya existe otro elemento con este identificador.')
      ids.add(key)
    })
  }
  for (const [key, value] of Object.entries(c.identity)) {
    if (key !== 'biography') required('identity.' + key, value)
  }
  collection('racialTraits', c.racialTraits)
  c.racialTraits.forEach((trait, i) => required('racialTraits[' + i + '].description', trait.description))
  for (const [key, attribute] of Object.entries(c.attributes)) {
    collection('attributes.' + key + '.skills', attribute.skills)
  }
  const { mainHand, secondaryHand, armor } = c.equipment
  for (const [key, weapon] of Object.entries({ mainHand, secondaryHand })) {
    if (!weapon) continue
    for (const field of ['id', 'name', 'damage'] as const) required('equipment.' + key + '.' + field, weapon[field])
  }
  if (mainHand && mainHand.id === secondaryHand?.id) {
    error('equipment.secondaryHand.id', 'DUPLICATE_ID', 'Distingue las dos armas con identificadores diferentes.')
  }
  collection('equipment.armor', armor)
  armor.forEach(({ durability }, i) => {
    if (durability < 0) error('equipment.armor[' + i + '].durability', 'DURABILITY', 'La durabilidad no puede ser negativa.')
  })
  collection('inventory', c.inventory)
  c.inventory.forEach(({ category, quantity, equippedQuantity }, i) => {
    const path = 'inventory[' + i + '].'
    if (!['Armas', 'Armaduras', 'Objetos Varios'].includes(category)) {
      error(path + 'category', 'CATEGORY', 'Elige Armas, Armaduras u Objetos Varios.')
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      error(path + 'quantity', 'QUANTITY', 'Usa una cantidad entera positiva dentro del rango seguro.')
    }
    if (!Number.isSafeInteger(equippedQuantity) || equippedQuantity < 0 || equippedQuantity > quantity) {
      error(path + 'equippedQuantity', 'EQUIPPED', 'Equipa un número entero entre cero y la cantidad total.')
    }
  })
  for (const key of ['talents', 'miracles', 'masteries'] as const) {
    collection(key, c[key])
    c[key].forEach(({ id }, i) => {
      const known = catalogs[key].some(item => item.id === (key === 'talents' ? canonical(id) : id))
      if (!known) issues.push({
        path: key + '[' + i + '].id', code: 'MANUAL_ABILITY', severity: 'warning', kind: 'compatibility',
        message: 'Capacidad personalizada. Revisa sus efectos con el máster.',
      })
    })
  }
  for (const key of ['ethicsXp', 'mentalityXp', 'styleXp'] as const) {
    if (c.progression[key] !== 0) issues.push({
      path: 'progression.' + key, code: 'REVIEW_COUNTER', severity: 'warning', kind: 'normative',
      message: 'Confirma con el máster el límite provisional de este contador de personalidad.',
    })
  }
}

export function validateDraftStructure(draft:CharacterDraft,id:string) {
  const {resources, combat, ...fields}=draft
  Reflect.deleteProperty(fields,'mode')
  // Los cuatro ceros internos solo completan la entrada del motor. Nunca se publican.
  function resource(input: CharacterDraft['resources']['health']) {
    return { maximum: 0, ...input, current: input?.current === 'maximum' ? 0 : input?.current }
  }
  return validateCharacter({
    id, ...fields, combat: { initiative: 0, dodge: 0, ...combat },
    resources: { ...resources, health: resource(resources?.health), mana: resource(resources?.mana) },
  })
}

export function buildCharacterFromDraft(draft: CharacterDraft, id: string): BuildResult {
  if (!draft || typeof draft !== 'object') {
    return structural([{ path: '', code: 'INVALID_TYPE', message: 'Falta el borrador.' }])
  }
  const { mode, resources, combat } = draft
  const reserved = [
    [draft, 'id', 'id'], [combat, 'initiative', 'combat.initiative'], [combat, 'dodge', 'combat.dodge'],
    [resources?.health, 'maximum', 'resources.health.maximum'],
    [resources?.mana, 'maximum', 'resources.mana.maximum'],
  ] as const
  for (const [object, key, path] of reserved) {
    if (object && Object.hasOwn(object, key)) {
      return structural([{ path, code: 'UNKNOWN_PROPERTY', message: 'Este campo se obtiene fuera del borrador.' }])
    }
  }
  if (mode !== 'new' && mode !== 'transcription') {
    return structural([{ path: 'mode', code: 'INVALID_TYPE', message: 'Elige una modalidad de creación.' }])
  }
  const initial=validateDraftStructure(draft,id)
  if (!initial.valid) return structural(initial.errors)
  const c = structuredClone(initial.value)
  const issues: DraftIssue[] = []
  checkFields(c, issues)
  const stats = calculateCharacterStats(c)
  for (const [key, value] of Object.entries(stats)) {
    if (!Number.isFinite(value)) issues.push({
      path: 'stats.' + key, code: 'OVERFLOW', severity: 'error', kind: 'functional',
      message: 'El cálculo excede el rango numérico. Revisa atributos y modificadores.',
    })
  }
  c.combat.initiative = stats.initiative
  c.combat.dodge = stats.dodge
  c.resources.health.maximum = stats.maxHealth
  c.resources.mana.maximum = stats.maxMana
  for (const key of ['health', 'mana'] as const) {
    const value = c.resources[key]
    if (resources[key].current === 'maximum') value.current = value.maximum
    if (value.current < 0 || value.current > value.maximum) issues.push({
      path: 'resources.' + key + '.current', code: 'RESOURCE_RANGE', severity: 'error', kind: 'functional',
      message: 'El valor actual debe estar entre cero y el máximo calculado.',
    })
  }
  if (issues.some(issue => issue.severity === 'error')) return { ok: false, issues }
  const final = validateCharacter(c)
  return final.valid ? { ok: true, character: final.value, issues } : structural(final.errors)
}

export function validateCharacterDraft(draft: CharacterDraft, id: string) {
  return buildCharacterFromDraft(draft, id).issues
}
