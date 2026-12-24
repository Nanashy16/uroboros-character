import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { stripTypeScriptTypes } from 'node:module'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createIndexedDbCharacterRepository } from '../src/infrastructure/local/character-repository.ts'
import { wololo } from '../src/fixtures/wololo.ts'

test('Valida argumentos antes de acceder al almacenamiento', async () => {
  const repo = createIndexedDbCharacterRepository()
  for (const result of [repo.getById(' '), repo.save({}, null), repo.save(wololo, 0),
    repo.list('other'), repo.restore('a', 1.5), repo.setActiveCharacterId('')])
    await assert.rejects(result, { code: 'INVALID_DATA' })
})

async function exercise(repoFactory, input) {
  function check(ok, label) { if (!ok) throw Error(label) }
  async function rejects(promise, code) {
    try { await promise } catch (error) { check(error.code === code, JSON.stringify(error)); return }
    throw Error('Se esperaba ' + code)
  }
  const name = crypto.randomUUID()
  const a = repoFactory(name)
  const b = repoFactory(name)
  const id = input.id
  check((await a.list()).length === 0 && await a.getById(id) === null, 'vacío')
  const copy = structuredClone(input)
  const pending = a.save(copy, null)
  copy.money++
  const first = await pending
  check(first.revision === 1 && first.character.money === input.money, 'copia inicial')
  first.character.money++
  check(JSON.stringify((await b.getById(id)).character) === JSON.stringify(input), 'reapertura')
  await rejects(b.save(input, null), 'DUPLICATE_ID')
  const results = await Promise.allSettled([a.save(input, 1), b.save({...input, money: 9}, 1)])
  const winner = results.find(r => r.status === 'fulfilled')?.value
  const error = results.find(r => r.status === 'rejected')?.reason
  check(winner?.revision === 2 && error?.code === 'REVISION_CONFLICT' &&
    error.expected === 1 && error.actual === 2 && winner.createdAt === first.createdAt &&
    (await a.getById(id)).character.money === winner.character.money, 'concurrencia')
  await rejects(a.deletePermanently(id, 2), 'INVALID_STATE')
  await rejects(a.setActiveCharacterId('missing'), 'NOT_FOUND')
  await a.setActiveCharacterId(id)
  check(await b.getActiveCharacterId() === id, 'selección')
  await a.moveToTrash(id, 2)
  check(await b.getActiveCharacterId() === null && !(await a.list()).length &&
    (await a.list('trash'))[0].revision === 3 && (await b.getById(id)).deletedAt, 'papelera')
  await rejects(a.setActiveCharacterId(id), 'INVALID_STATE')
  await rejects(a.save(input, null), 'DUPLICATE_ID')
  await rejects(a.save(input, 3), 'INVALID_STATE')
  await a.save({...input, id: 'other'}, null)
  await a.setActiveCharacterId('other')
  check((await a.restore(id, 3)).revision === 4 && await b.getActiveCharacterId() === 'other', 'restauración')
  await a.setActiveCharacterId(null)
  await a.moveToTrash(id, 4)
  await rejects(a.deletePermanently(id, 3), 'REVISION_CONFLICT')
  await a.deletePermanently(id, 5)
  check(await b.getById(id) === null, 'borrado')

  async function inject(record) {
    await new Promise((resolve, reject) => {
      const open = indexedDB.open(name)
      open.onerror = () => reject(open.error)
      open.onsuccess = () => {
        const db = open.result
        const tx = db.transaction('characters', 'readwrite')
        tx.oncomplete = resolve
        tx.onabort = () => reject(tx.error)
        tx.objectStore('characters').put(record)
        db.close()
      }
    })
  }
  const max = Number.MAX_SAFE_INTEGER
  await inject({...first, revision: max})
  await a.setActiveCharacterId(id)
  await rejects(a.moveToTrash(id, max), 'INVALID_DATA')
  check(await b.getActiveCharacterId() === id && (await b.getById(id)).revision === max, 'rollback')
  await inject({...first, schemaVersion: 2})
  await rejects(a.list(), 'INVALID_DATA')
  await rejects(a.getById(id), 'INVALID_DATA')
  await rejects(a.save(input, 1), 'INVALID_DATA')
  await new Promise((resolve, reject) => {
    const open = indexedDB.open(name, 2)
    open.onsuccess = () => { open.result.close(); resolve() }
    open.onerror = () => reject(open.error)
  })
  await rejects(a.list(), 'STORAGE_ERROR')
}

test('IndexedDB real en Chrome', { timeout: 45000 }, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'uroboros-'))
  const { promise, resolve, reject } = Promise.withResolvers()
  const server = createServer((req, res) => {
    if (req.url === '/') return res.end(`<!doctype html><script type="module">
      try {
        const mod = await import('/src/infrastructure/local/character-repository.ts')
        await (${exercise})(mod.createIndexedDbCharacterRepository, ${JSON.stringify(wololo).replaceAll('<','\\u003c')})
        await fetch('/ok')
      } catch(e) { await fetch('/fail', {method:'POST', body:e.stack || JSON.stringify(e)}) }
    </script>`)
    if (req.url === '/ok') { resolve(); return res.end() }
    if (req.url === '/fail') {
      let body = ''
      req.on('data', chunk => body += chunk)
      req.on('end', () => { reject(Error(body)); res.end() })
      return
    }
    if (/^\/src\/[a-z/-]+\.ts$/.test(req.url)) {
      res.setHeader('Content-Type', 'text/javascript')
      return res.end(stripTypeScriptTypes(readFileSync('.' + req.url, 'utf8')))
    }
    res.writeHead(404).end()
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const child = spawn(process.env.CHROME_BIN || 'google-chrome', ['--headless', '--disable-gpu',
    '--user-data-dir=' + dir, 'http://127.0.0.1:' + server.address().port], {stdio: 'inherit'})
  child.on('error', reject)
  child.on('exit', code => reject(Error('Chrome terminó con código ' + code)))
  t.after(async () => {
    server.close()
    server.closeAllConnections()
    if (child.pid && child.exitCode === null && !child.signalCode) {
      await new Promise(resolve => { child.once('exit', resolve); child.kill() })
    }
    rmSync(dir, {recursive:true, force:true, maxRetries:5})
  })
  await promise
})
