import { createCharacterId, createEmptyDraft, type CharacterDraft } from './draft.ts'
import type { CreationOrigin } from './transition'

export const steps = ['identity','attributes','progression','equipment','abilities','combat','review'] as const
export type Step = typeof steps[number]
export type Attempt = {
  version: 1
  id: string
  draft: CharacterDraft
  step: Step
  visited: Step[]
  pending: Step[]
  origin: CreationOrigin | { kind: 'preview' }
  updated: string
  uncertain: boolean
}

export function startAttempt(mode: CharacterDraft['mode'], origin: Attempt['origin']): Attempt {
  return {
    version: 1, id: createCharacterId(), draft: createEmptyDraft(mode), origin: { ...origin },
    step: 'identity', visited: ['identity'], pending: [], uncertain: false, updated: new Date().toISOString(),
  }
}

export function navigate(a: Attempt, step: Step, defer = false): Attempt {
  const visited = [...new Set([...a.visited, step])]
  const pending = defer ? [...new Set([...a.pending, a.step])] : a.pending
  return { ...a, step, visited, pending }
}

// Esquema del editor. No exige campos ya completados ni interpreta el texto provisional.
type Rule = (value: unknown) => boolean
function shape(required: Record<string, Rule>, optional: Record<string, Rule> = {}): Rule {
  return value => {
    if (!value || typeof value !== 'object' || Array.isArray(value) ||
        Object.getPrototypeOf(value) !== Object.prototype) return false
    const fields = { ...required, ...optional }
    return Object.keys(required).every(key => Object.hasOwn(value, key)) &&
      Reflect.ownKeys(value).every(key => typeof key === 'string' && Object.hasOwn(fields,key) &&
        Object.prototype.propertyIsEnumerable.call(value,key) && fields[key](Reflect.get(value,key)))
  }
}
const list = (item: Rule): Rule => v => Array.isArray(v) && Reflect.ownKeys(v).length === v.length + 1 &&
  Array.from(v).every(item)
const text: Rule = v => v === null || typeof v === 'string'
const numeric: Rule = v => text(v) || (typeof v === 'number' && Number.isFinite(v) &&
  Math.abs(v) <= Number.MAX_SAFE_INTEGER && !Object.is(v,-0))
const id: Rule = v => typeof v === 'string' && !!v.trim()
const named = { id: text, name: text }
const attribute = shape({ value:numeric, skills:list(shape({ ...named, value:numeric })) })
const resource = shape({ current:numeric })
const weapon = shape({ ...named, tier:numeric, impact:numeric, damage:text })
const abilities = list(shape(named,{ description:text, requirements:text, actionType:text, source:text }))
const draft = shape({
  mode: v => v === 'new' || v === 'transcription',
  identity: shape({ name:text, race:text, ethics:text, mentality:text, style:text },{ biography:text }),
  racialTraits: list(shape({ ...named, description:text })),
  attributes: shape({
    strength:attribute, dexterity:attribute, vitality:attribute, intelligence:attribute, wisdom:attribute, energy:attribute,
  }),
  progression: shape({ totalXp:numeric, availableXp:numeric, ethicsXp:numeric, mentalityXp:numeric, styleXp:numeric }),
  money:numeric,
  resources: shape({ health:resource, mana:resource }),
  combat: shape({ physicalProtection:numeric, magicalProtection:shape({
    fire:numeric, water:numeric, light:numeric, arcane:numeric, earth:numeric, wind:numeric, darkness:numeric,
  }) }),
  equipment: shape({ armor:list(shape({ ...named, tier:numeric, durability:numeric })) },
    { mainHand:weapon, secondaryHand:weapon }),
  inventory: list(shape({ ...named, category:text, quantity:numeric, equippedQuantity:numeric },{ tier:numeric })),
  talents:abilities, miracles:abilities, masteries:abilities,
},{
  ruleModifiers:shape({},{
    penalty:numeric, maxHealthBonus:numeric, maxHealthReduction:numeric, maxHealthMultiplier:numeric,
    maxManaBonus:numeric, maxManaReduction:numeric, maxManaMultiplier:numeric, initiativeBonus:numeric,
    initiativeReduction:numeric, dodgeEquipmentBonus:numeric, dodgeTemporaryBonus:numeric, dodgeReduction:numeric,
  }),
})
const origin: Rule = v => shape({ kind:k => k === 'preview' || k === 'first' || k === 'empty' })(v) ||
  shape({ kind:k => k === 'orphan', id })(v) ||
  shape({ kind:k => k === 'selected', id, revision:r => typeof r === 'number' && Number.isSafeInteger(r) && r > 0 })(v)
const step: Rule = v => steps.some(s => s === v)
const container = shape({
  version:v => v === 1, id:v => typeof v === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v),
  updated:v => typeof v === 'string' && Number.isFinite(Date.parse(v)) && new Date(v).toISOString() === v,
  step, visited:list(step), pending:list(step), draft, origin, uncertain:v => typeof v === 'boolean',
})

function valid(input: unknown): input is Attempt {
  if (!container(input)) return false
  const { step,visited,pending } = input as Attempt
  return visited.includes(step) && visited.includes('identity') &&
    new Set(visited).size === visited.length && new Set(pending).size === pending.length &&
    pending.every(s => visited.includes(s) && s !== 'review')
}

export type Recovery = { kind:'ready'; attempt:Attempt } |
  { kind:'absent' | 'corrupt' | 'version' | 'invalid' | 'unavailable' }

export function decode(raw: string | null): Recovery {
  if (raw === null) return { kind:'absent' }
  let value: unknown
  try { value = JSON.parse(raw) } catch { return { kind:'corrupt' } }
  if (value && typeof value === 'object' && 'version' in value && value.version !== 1)
    return { kind:'version' }
  // Solo se admite el formato compacto emitido por el escritor. Así se detectan
  // redondeos, subdesbordamientos y claves repetidas antes de ofrecer recuperación.
  try {
    if (valid(value) && JSON.stringify(value) === raw) return { kind:'ready', attempt:value }
  } catch { return { kind:'invalid' } }
  return { kind:'invalid' }
}
export const previewKey = 'uroboros.preview.characterCreation.draft.v1'
type StorageApi = Pick<Storage,'getItem'|'setItem'|'removeItem'>

export function openDraft(access: () => StorageApi, key = previewKey) {
  let expected: string | null
  let recovery: Recovery
  let closed = false
  try {
    expected = access().getItem(key)
    recovery = decode(expected)
  } catch {
    expected = null
    recovery = { kind:'unavailable' }
  }
  const owner = recovery.kind === 'ready' ? recovery.attempt.id : undefined
  let bound = owner
  return {
    recovery,
    save(a: Attempt) {
      try {
        if (closed || !['ready','absent','unavailable'].includes(recovery.kind) ||
            (bound && a.id !== bound) || !valid(a)) return false
        const data = JSON.stringify(a)
        const storage = access()
        if (storage.getItem(key) !== expected) return false
        if (expected !== data) storage.setItem(key,data)
        expected = data
        bound = a.id
        const stored = storage.getItem(key)
        return stored === data && decode(stored).kind === 'ready'
      } catch { return false }
    },
    discard() {
      if (closed) return false
      try {
        if (expected !== null) {
          const storage = access()
          if (storage.getItem(key) !== expected) return false
          storage.removeItem(key)
          if (storage.getItem(key) !== null) return false
        }
        closed = true
        return true
      } catch { return false }
    },
  }
}
