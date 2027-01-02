import test from 'node:test'
import assert from 'node:assert/strict'
import { createIndexedDbCharacterRepository } from '../src/infrastructure/local/character-repository.ts'
import { wololo } from '../src/fixtures/wololo.ts'

test('Valida argumentos antes de acceder al almacenamiento', async () => {
  const repo = createIndexedDbCharacterRepository()
  for (const result of [repo.getById(' '), repo.save({}, null), repo.save(wololo, 0),
    repo.list('other'), repo.restore('a', 1.5), repo.setActiveCharacterId('')])
    await assert.rejects(result, { code: 'INVALID_DATA' })
})

import { executable, origin, profile, session } from './helpers/chrome.mjs'
import { randomUUID } from 'node:crypto'

test('B-02 excepciones de inspección y clonación', async () => {
  const repo = createIndexedDbCharacterRepository()
  const {proxy,revoke} = Proxy.revocable(wololo,{})
  revoke()
  for (const value of [proxy, new Proxy(wololo,{}), new Proxy(wololo,{ownKeys(){throw Error()}})])
    await assert.rejects(repo.save(value,null),{code:'INVALID_DATA'})
  let read = false
  await assert.rejects(repo.save({...wololo,get id(){read=true; return 'a'}},null),{code:'INVALID_DATA'})
  assert.equal(read,false)
})

test('B-03 ejecutable explícito, ausente, inicio fallido y salida prematura', async t => {
  assert.equal(executable({CHROME_BIN:process.execPath}),process.execPath)
  const missing = '/inexistente/uroboros/chrome'
  assert.throws(()=>executable({CHROME_BIN:missing}),/CHROME_BIN/)
  const dir = profile(t)
  await assert.rejects(session(dir, assert.fail, missing))
  await assert.rejects(session(dir, assert.fail, process.execPath))
})

const input = JSON.stringify(wololo)
async function client(tab,url,name) {
  const evaluate = await tab(url)
  await evaluate(`(async () => {
    const mod = await import('/src/infrastructure/local/character-repository.ts')
    window.repo = mod.createIndexedDbCharacterRepository('${name}')
    window.input = ${input}
    window.id = input.id
  })()`)
  const request = code => evaluate(`(async () => {try {return await (${code})}
    catch(e){if(!e.code) throw e; return {code:e.code, cause:e.cause?.name}}})()`)
  request.command = evaluate.command
  return request
}

test('B-01 Chrome real · escenarios aislados', {timeout:180000}, async t => {
  const bin = executable()
  const url = await origin(t)
  const dir = profile(t)
  await session(dir,async tab => {
    const page = await tab(url)
    for (const key of ['lifecycle','retirement','copies','corruption','selection','overflow',
      'rollback','migration','barrier','failedMigration','versionChange','blocked','queued']) {
      await t.test(key, () => page(`import('/scenarios.mjs').then(m=>m.run('${key}',${input}))`))
    }

    const aTab = await tab(url)
    const bTab = await tab(url)
    const race = async (before, left, right, expected, verify) => {
      const name = randomUUID()
      const init = `import('/src/infrastructure/local/character-repository.ts').then(m=>{
        window.repo=m.createIndexedDbCharacterRepository('${name}'); window.input=${input};window.id=input.id
      })`
      await Promise.all([aTab(init),bTab(init)])
      await aTab(`(async()=>{${before}})()`)
      const request = (page,code) => page(`${code}.then(()=> 'OK',e=>e.code)`)
      const results = await Promise.all([request(aTab,left),request(bTab,right)])
      assert.deepEqual(results.sort(),expected.sort())
      assert.equal(await bTab(`(async()=>${verify})()`),true)
    }
    const save = 'repo.save(input,null)'
    const create = 'await '+save+';'
    const trash = create+'await repo.moveToTrash(id,1);'
    const remove = 'repo.deletePermanently(id,2)'
    await t.test('dos pestañas · creación',()=>race('',save,save,['OK','DUPLICATE_ID'],
      '(await repo.list()).length===1'))
    await t.test('dos pestañas · edición',()=>race(create,'repo.save({...input,money:41},1)',
      'repo.save({...input,money:42},1)',['OK','REVISION_CONFLICT'],
      '[41,42].includes((await repo.getById(id)).character.money) && (await repo.getById(id)).revision===2'))
    await t.test('dos pestañas · edición y papelera',()=>race(create,'repo.save(input,1)',
      'repo.moveToTrash(id,1)',['OK','REVISION_CONFLICT'],'(await repo.getById(id)).revision===2'))
    await t.test('dos pestañas · retirada y creación',()=>race(trash,remove,save,
      ['OK','DUPLICATE_ID'],'(await repo.getById(id))===null'))
    await t.test('dos pestañas · doble borrado',()=>race(trash,remove,remove,
      ['OK','NOT_FOUND'],'(await repo.getById(id))===null'))
    await t.test('dos pestañas · personajes distintos',()=>race('',save,'repo.save({...input,id:"y"},null)',
      ['OK','OK'],'(await repo.list()).length===2'))
    await t.test('dos pestañas · restauración y selección',()=>race(trash+'await repo.save({...input,id:"y"},null);',
      'repo.restore(id,2)','repo.setActiveCharacterId("y")',['OK','OK'],
      '(await repo.getActiveCharacterId())==="y" && (await repo.getById(id)).deletedAt===null'))
    for (const restore of [true,false]) {
      await t.test(restore?'restaurar y eliminar':'seleccionar y enviar a papelera',async()=>{
        const name = randomUUID()
        const a = await client(tab,url,name), b = await client(tab,url,name)
        assert.equal((await a(save)).revision,1)
        if (restore) assert.equal((await a('repo.moveToTrash(id,1)')).revision,2)
        const [first,second] = await Promise.all([
          a(restore?'repo.restore(id,2)':'repo.setActiveCharacterId(id)'),
          b(restore?remove:'repo.moveToTrash(id,1)')])
        if (restore) {
          if (first.code) {
            assert.equal(first.code,'NOT_FOUND')
            assert.equal(second,undefined)
            assert.equal(await a('repo.getById(id)'),null)
          } else {
            assert.equal(first.revision,3)
            assert.equal(second.code,'REVISION_CONFLICT')
            assert.deepEqual(await a('repo.getById(id)'),first)
          }
        } else {
          assert.ok(first===undefined || first.code==='INVALID_STATE')
          assert.equal(second.revision,2)
          assert.equal(await a('repo.getActiveCharacterId()'),null)
        }
      })
    }
  },bin)
})

test('A-02 dos procesos Chrome · mismo perfil y origen', {timeout:120000}, async t => {
  const bin = executable()
  const url = await origin(t), dir = profile(t), name = randomUUID()
  const read = 'Promise.all([repo.list(),repo.list("trash"),repo.getActiveCharacterId()])'
  const expected = await session(dir,async tab=>{
    const a = await client(tab,url,name)
    assert.equal((await a('repo.save(input,null)')).revision,1)
    assert.equal((await a('repo.save({...input,money:555},1)')).revision,2)
    assert.equal(await a('repo.setActiveCharacterId(id)'),undefined)
    for (const other of ['trash','gone']) {
      assert.equal((await a(`repo.save({...input,id:"${other}"},null)`)).revision,1)
      assert.equal((await a(`repo.moveToTrash("${other}",1)`)).revision,2)
    }
    assert.equal(await a('repo.deletePermanently("gone",2)'),undefined)
    const result = await a(read)
    assert.deepEqual(result[0][0].character,{...wololo,money:555})
    assert.equal(result[1][0].character.id,'trash')
    assert.equal(result[2],wololo.id)
    return result
  },bin)
  await session(dir,async tab=>{
    const b = await client(tab,url,name)
    assert.deepEqual(await b(read),expected)
    assert.equal((await b('repo.save({...input,id:"gone"},null)')).code,'DUPLICATE_ID')
    const empty = await client(tab,url,randomUUID())
    assert.deepEqual(await empty(read),[[],[],null])
  },bin)
  await session(profile(t),async tab=>{
    const isolated = await client(tab,url,name)
    assert.deepEqual(await isolated(read),[[],[],null])
  },bin)
})

test('M-02 cuota real limitada en perfil temporal', {timeout:100000},async t=>{
  const bin = executable(), url = await origin(t)
  await session(profile(t),async tab=>{
    const a = await client(tab,url,randomUUID())
    const original = await a('repo.save(input,null)')
    assert.equal(original.revision,1)
    assert.equal(await a('repo.setActiveCharacterId(id)'),undefined)
    await a.command('Storage.overrideQuotaForOrigin',{origin:url, quotaSize:1024})
    const quota = await a.command('Storage.getUsageAndQuota',{origin:url})
    assert.equal(quota.overrideActive,true)
    assert.equal(quota.quota,1024)
    // Dejar caducar la reserva de espacio de la primera escritura de IndexedDB.
    await new Promise(resolve => setTimeout(resolve,31000))
    const result = await a('repo.save({...input,identity:{...input.identity,biography:Array.from({length:60000},()=>crypto.randomUUID()).join("")}},1)')
    assert.equal(result.code,'STORAGE_ERROR')
    assert.equal(result.cause,'QuotaExceededError')
    assert.deepEqual(await a('repo.getById(id)'),original)
    assert.equal(await a('repo.getActiveCharacterId()'),wololo.id)
  },bin)
})
