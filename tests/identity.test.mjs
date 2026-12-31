import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../src/application/exchange/codec.ts'
import { createSession } from '../src/application/session.ts'
import { prepareIdentity, startIdentity } from '../src/features/character/identity.ts'
import { wololo } from '../src/fixtures/wololo.ts'

test('Identidad · corrección independiente sobre copia ExchangeV1 y texto opcional', () => {
  const { document } = deserialize(readFileSync(new URL('./fixtures/exchange/character.json', import.meta.url)))
  const base = document.records[0].character
  const expected = structuredClone(base)
  const draft = startIdentity(base)
  draft.identity.biography = ''
  delete expected.identity.biography
  draft.identity.ethics = expected.identity.ethics = 'Personalizada'
  draft.identity.race = expected.identity.race = 'Otra'
  const result = prepareIdentity(base, draft)
  assert.equal(result.warnings.length, 2)
  assert.deepEqual(result.candidate, expected)
  document.records[0].character = result.candidate
  assert.deepEqual(deserialize(serialize(document)).document.records[0].character, expected)
})

test('Identidad · conservar ID, alta y baja sin mutar el original', () => {
  const draft = startIdentity(wololo)
  draft.traits[0].trait.name = 'Nuevo'
  draft.traits.splice(1,1)
  const trait = { id:'nuevo', name:'Otro', description:'Texto' }
  draft.traits.push({ original:null, trait })
  const { candidate, differences } = prepareIdentity(wololo,draft)
  assert.equal(differences.length,3)
  assert.equal(wololo.racialTraits[0].name,'Adaptabilidad')
  assert.deepEqual(candidate,{ ...wololo, racialTraits:[{ ...wololo.racialTraits[0],name:'Nuevo' },wololo.racialTraits[2],trait] })
  trait.name = 'Cambio posterior'
  assert.equal(candidate.racialTraits[2].name,'Otro')
})

test('Identidad · sin diferencias, obligatorios e identificadores inválidos', () => {
  const draft = startIdentity(wololo)
  assert.equal(prepareIdentity(wololo,draft).candidate,wololo)
  draft.identity.name = '   '
  draft.traits[0].trait.description = ''
  draft.traits.push({ original:null,trait:draft.traits[1].trait })
  const result = prepareIdentity(wololo,draft)
  assert.equal(result.candidate,wololo)
  assert.deepEqual(Object.keys(result.errors),['name','trait-0-description','trait-3-name'])
})

for (const mode of ['revision','removed','other','double']) {
  test('Identidad · aislamiento de sesión ' + mode, async () => {
    let record = { character:wololo, revision:3 }
    let saves = 0
    const session = createSession(async()=>record,async(character,revision)=>{
      saves++
      assert.equal(revision,3)
      return { character,revision:4 }
    })
    await session.start()
    const commit = session.identityEditor()
    const draft = startIdentity(wololo)
    assert.equal(commit(draft),false)
    draft.identity.name = 'Otra'
    if (mode === 'double') assert.equal(commit(draft),true)
    else {
      record = mode === 'removed' ? null : { revision:4,character: mode === 'other' ? {...wololo,id:'otro'} : wololo }
      await session.resume()
    }
    assert.equal(commit(draft),false)
    await session.flush()
    assert.equal(saves,mode === 'double' ? 1 : 0)
    session.dispose()
  })
}
