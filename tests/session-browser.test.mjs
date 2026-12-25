import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { executable, profile, session } from './helpers/chrome.mjs'

test('React StrictMode, dos pestañas, reinicio y transacciones reales', {timeout:120000}, async t=>{
  const bin = executable()
  const dir = profile(t)
  const server = await createServer({server:{host:'127.0.0.1', port:0}})
  t.after(()=>server.close())
  await server.listen()
  const url = new URL(server.resolvedUrls.local[0]).origin
  const ready = async tab=>{
    const page = await tab(url)
    await page(`window.until = async text=>{
      for(let i=0;i<300;i++){
        if(document.querySelector('.save-status')?.textContent===text) return true
        await new Promise(resolve=>setTimeout(resolve,30))
      }
      throw Error(document.body.innerText)
    }; until('Guardado')`)
    return page
  }
  const read = `import('/src/infrastructure/local/character-repository.ts').then(async m=>{
    const repo=m.createIndexedDbCharacterRepository()
    return [await repo.getActiveCharacterId(),await repo.list()]
  })`
  const click = `document.querySelector('[aria-label="Modificar Vida"] button').click()`
  let expected
  await session(dir,async tab=>{
    const a = await ready(tab)
    const b = await ready(tab)
    const [id,records] = await a(read)
    assert.notEqual(id,'wololo')
    assert.equal(records.length,1)
    assert.equal(records[0].character.id,id)
    assert.equal(records[0].revision,1)
    await a(click+"; window.dispatchEvent(new Event('pagehide')); Promise.resolve().then(()=>until('Guardado'))")
    expected = await a(read)
    assert.equal(expected[1][0].revision,2)
    assert.equal(expected[1][0].character.resources.health.current,30)
    await b(click+"; until('Conflicto de sesión')")
    assert.deepEqual(await b(read),expected)
  },bin)
  await session(dir,async tab=>{
    const page = await ready(tab)
    assert.deepEqual(await page(read),expected)
    assert.equal(await page(`!!document.querySelector('[aria-label^="Vida: 30 "]')`),true)
    assert.equal(await page(`document.querySelectorAll('nav button').length`),4)
    assert.equal(await page(`import('/src/infrastructure/local/character-repository.ts').then(async m=>{
      const seed=()=>({id:'invalido'})
      const original=(await m.createIndexedDbCharacterRepository().list())[0].character
      const fresh=()=>({...original,id:crypto.randomUUID()})
      const name=crypto.randomUUID()
      const repo=m.createIndexedDbCharacterRepository(name)
      try { await m.loadSession(seed,name); return false } catch(e){if(e.code!=='INVALID_DATA') throw e}
      if((await repo.list()).length || await repo.getActiveCharacterId()) return false
      const [x,y]=await Promise.all([m.loadSession(fresh,name),m.loadSession(fresh,name)])
      if(x.character.id!==y.character.id || (await repo.list()).length!==1) return false
      await repo.setActiveCharacterId(null)
      try {await m.saveSession(x.character,1,name);return false} catch(e){if(e.code!=='INVALID_STATE') throw e}
      await repo.moveToTrash(x.character.id,1)
      await repo.deletePermanently(x.character.id,2)
      if(await m.loadSession(fresh,name)) return false
      const legacy=crypto.randomUUID()
      await m.createIndexedDbCharacterRepository(legacy).list()
      return (await m.loadSession(fresh,legacy))===null
    })`),true)
  },bin)
})
