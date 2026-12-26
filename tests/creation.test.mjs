import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

const hooks = registerHooks({
  resolve(specifier, context, next) {
    const result = next(specifier, context)
    const path = result.url.split('/src/').pop()
    assert.match(path, /^(application\/(creation|persistence\/validation)|domain\/uroboros)\//)
    assert.doesNotMatch(path, /fixture|wololo|test-data|indexeddb/i)
    return result
  },
})
const { createEmptyDraft, createCharacterId, createManualAbility, fromCatalog } =
  await import('../src/application/creation/draft.ts')
const { buildCharacterFromDraft: build, validateCharacterDraft } =
  await import('../src/application/creation/build.ts')
hooks.deregister()
const { calculateCharacterStats } = await import('../src/domain/uroboros/rules/character-stats.ts')
const { talentsCatalog } = await import('../src/domain/uroboros/catalog/talents.ts')
const { korPsalms } = await import('../src/domain/uroboros/kor-psalms.ts')
const { validateCharacter } = await import('../src/application/persistence/validation/validate-character.ts')

function simple() {
  const d = createEmptyDraft()
  d.identity = { name: 'Luz', race: 'Elfa', ethics: 'A', mentality: 'B', style: 'C' }
  for (const a of Object.values(d.attributes)) a.value = 0
  d.attributes.intelligence.value = 1
  for (const key of Object.keys(d.progression)) d.progression[key] = 0
  d.money = 0
  d.resources.health.current = 'maximum'
  d.resources.mana.current = 12
  d.combat.physicalProtection = 0
  for (const key of Object.keys(d.combat.magicalProtection)) d.combat.magicalProtection[key] = 0
  return d
}

function item() {
  return { id: 'a', name: 'Piedra solar', category: 'Objetos Varios', quantity: 2, equippedQuantity: 1 }
}

test('Borradores sin valores heredados ni referencias comunes en Node', () => {
  const a = createEmptyDraft()
  const b = createEmptyDraft()
  assert.equal(typeof window, 'undefined')
  assert.equal(a.ruleModifiers, undefined)
  assert.equal(a.resources.health.current, null)
  assert.equal(a.attributes.energy.value, null)
  assert.equal(build(a, 'a').ok, false)
  a.inventory.push(item())
  a.attributes.energy.skills.push({})
  assert.deepEqual(b, createEmptyDraft())
  assert.deepEqual(a.attributes.wisdom.skills, [])
  assert.deepEqual(b.inventory, [])
})

test('Personaje mínimo, N-01 y máximos explícitos o manuales', () => {
  const { character: c, issues } = build(simple(), 'a')
  assert.deepEqual(issues, [])
  assert.equal(validateCharacter(c).valid, true)
  assert.deepEqual(c.resources, { health: { maximum: 21, current: 21 }, mana: { maximum: 12, current: 12 } })
  assert.equal(c.combat.dodge, 10)
  assert.equal(c.combat.initiative, 0)
  assert.equal(c.ruleModifiers, undefined)
  assert.deepEqual(c.equipment, { armor: [] })
  assert.deepEqual(c.talents, [])
})

test('Mismo nombre, UUID distintos, recálculo estable e inyección determinista', () => {
  const draft = simple()
  const id = createCharacterId()
  assert.equal(createCharacterId(() => 'fijo'), 'fijo')
  const first = build(draft, id)
  assert.deepEqual(first, build(draft, id))
  const other = build(draft, createCharacterId())
  assert.equal(first.character.identity.name, other.character.identity.name)
  assert.notEqual(first.character.id, other.character.id)
  assert.equal(build(draft, ' ').ok, false)
})

test('Transcripción, colecciones independientes, XP de reserva y modificadores', () => {
  const d = simple()
  d.mode = 'transcription'
  d.identity.biography = 'Una historia'
  d.racialTraits.push({ id: 'r', name: 'Vista', description: 'Nocturna' })
  d.money = 3.75
  d.attributes.strength.value = -1
  for (const a of Object.values(d.attributes)) a.skills.push({ id: 's', name: 'Arte', value: -2 })
  d.progression.availableXp = 42
  d.progression.styleXp = 99
  d.ruleModifiers = { maxHealthBonus: 4, maxManaMultiplier: 2, initiativeBonus: 6, dodgeTemporaryBonus: 1 }
  d.resources.health.current = 2
  d.resources.mana.current = 'maximum'
  d.equipment.mainHand = { id: 'w', name: 'Lanza', tier: 2, impact: 1, damage: '1d6' }
  d.equipment.secondaryHand = { ...d.equipment.mainHand, id: 'v' }
  d.equipment.armor.push({ id: 'a', name: 'Cuero', tier: 1, durability: 0 })
  d.inventory.push(item())
  const before = structuredClone(d)
  const { character: c, issues } = build(d, 'a')
  assert.deepEqual(d, before)
  assert.equal(issues[0].kind, 'normative')
  assert.equal(issues[0].severity, 'warning')
  for (const key of ['identity','racialTraits','money','attributes','progression','ruleModifiers','equipment','inventory']) {
    assert.deepEqual(c[key], d[key])
  }
  const stats = calculateCharacterStats(c)
  assert.deepEqual(c.resources.health, { maximum: stats.maxHealth, current: 2 })
  assert.deepEqual(c.resources.mana, { maximum: stats.maxMana, current: stats.maxMana })
  assert.equal(c.combat.initiative, stats.initiative)
  assert.equal(c.combat.dodge, stats.dodge)
  d.inventory[0].quantity = 10
  c.attributes.energy.skills[0].value = 7
  assert.equal(c.inventory[0].quantity, 2)
  assert.equal(d.attributes.energy.skills[0].value, -2)
})

test('Devoción N-02, salmos, milagros y capacidades manuales sin colisiones', () => {
  const d = simple()
  const talent = talentsCatalog.find(t => t.id === 'devocion-a-deidad')
  const data = { name: 'Luz', description: 'Brilla', requirements: 'Fe', actionType: 'Libre', source: 'Máster' }
  d.talents.push(fromCatalog(talent), createManualAbility(data, () => talent.id))
  d.miracles.push(fromCatalog(korPsalms[0]), fromCatalog(korPsalms[0].miracles[0]), { ...data, id: 'desconocido' })
  d.masteries.push(createManualAbility(data))
  const { character: c, issues } = build(d, 'a')
  assert.equal(c.talents[0].requirements, 'Sabiduría 2, Fe 4')
  assert.equal(c.talents[0].id, talent.id)
  assert.notEqual(c.talents[1].id, talent.id)
  assert.equal(c.miracles[0].id, korPsalms[0].id)
  for (const key of ['talents','miracles','masteries']) assert.deepEqual(c[key], d[key])
  assert.equal(issues.filter(i => i.kind === 'compatibility').length, 3)
  d.talents.push({ id: 'devocion-deidad', name: 'Devoción' })
  assert.equal(build(d, 'a').ok, false)
  d.talents.shift()
  assert.equal(build(d, 'a').ok, true)
})

for (const [path, value, code] of [
  ['identity.name', '', 'BLANK'], ['identity.race', '  ', 'BLANK'],
  ['money', null, 'INVALID_TYPE'], ['money', '3x', 'INVALID_TYPE'],
  ['attributes.energy.value', NaN, 'NON_FINITE_NUMBER'],
  ['combat.magicalProtection.fire', Infinity, 'NON_FINITE_NUMBER'],
  ['attributes.vitality.value', Number.MAX_VALUE, 'OVERFLOW'],
  ['resources.health.current', 22, 'RESOURCE_RANGE'], ['resources.mana.current', -1, 'RESOURCE_RANGE'],
  ['resources.mana.maximum', 42, 'UNKNOWN_PROPERTY'],
  ['inventory.0.category', 'Otros', 'CATEGORY'], ['inventory.0.id', ' ', 'BLANK'],
  ['inventory.0.quantity', 0, 'QUANTITY'], ['inventory.0.quantity', 1.5, 'QUANTITY'],
  ['inventory.0.quantity', 2 ** 53, 'QUANTITY'], ['inventory.0.equippedQuantity', 3, 'EQUIPPED'],
  ['inventory.0.equippedQuantity', -1, 'EQUIPPED'], ['inventory.0.equippedQuantity', 0.5, 'EQUIPPED'],
  ['inventory.1', item(), 'DUPLICATE_ID'],
  ['equipment.armor.0', { id: 'a', name: 'Cota', tier: 1, durability: -1 }, 'DURABILITY'],
]) {
  test('Rechaza sin alterar ' + path + ' = ' + value, () => {
    const d = simple()
    d.inventory.push(item())
    const parts = path.split('.')
    const key = parts.pop()
    parts.reduce((obj, part) => obj[part], d)[key] = value
    const before = structuredClone(d)
    const result = build(d, 'a')
    assert.equal(result.ok, false)
    assert.deepEqual(result.issues, validateCharacterDraft(d, 'a'))
    assert.ok(result.issues.some(i => i.code === code && i.path && i.message && i.severity === 'error'))
    assert.deepEqual(d, before)
  })
}
