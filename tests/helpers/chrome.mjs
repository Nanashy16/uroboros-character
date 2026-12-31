import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { accessSync, constants, readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, delimiter } from 'node:path'
import { stripTypeScriptTypes } from 'node:module'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'

export function executable(env = process.env) {
  const candidates = env.CHROME_BIN ? [env.CHROME_BIN] : [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...[env.PROGRAMFILES, env.LOCALAPPDATA].filter(Boolean).map(base =>
      join(base, 'Google/Chrome/Application/chrome.exe')),
    ...(env.PATH || '').split(delimiter).flatMap(dir =>
      ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome.exe'].map(bin => join(dir, bin))),
  ]
  for (const file of candidates) {
    try { accessSync(file, constants.X_OK); return file } catch { /* siguiente */ }
  }
  throw Error('Chrome no disponible. Configure CHROME_BIN con la ruta al ejecutable.')
}

export async function origin(t) {
  const server = createServer((req, res) => {
    if (req.url === '/') return res.end('<!doctype html><title>Repositorio</title>')
    if (req.url === '/scenarios.mjs') {
      res.setHeader('Content-Type', 'text/javascript')
      return res.end(readFileSync(new URL('./scenarios.mjs', import.meta.url)))
    }
    if (/^\/src\/[a-z/-]+\.ts$/.test(req.url)) {
      try {
        const source = readFileSync('.' + req.url, 'utf8')
        res.setHeader('Content-Type', 'text/javascript')
        return res.end(stripTypeScriptTypes(source))
      } catch { /* 404 */ }
    }
    res.writeHead(404).end()
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); server.closeAllConnections() })
  return 'http://127.0.0.1:' + server.address().port
}

export function profile(t) {
  const dir = mkdtempSync(join(tmpdir(), 'uroboros-'))
  t.after(() => rmSync(dir, {recursive:true, force:true, maxRetries:5}))
  return dir
}

// CDP por tuberías privadas. El proceso de Node mantiene el perfil entre sesiones.
export async function session(dir, work, binary = executable()) {
  const child = spawn(binary, ['--headless', '--disable-gpu', '--no-first-run',
    '--remote-debugging-pipe', '--user-data-dir=' + dir, 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const pending = new Map()
  let serial = 0, buffer = '', stopped
  function fail(error) {
    stopped = error
    for (const request of pending.values()) request.reject(error)
    pending.clear()
  }
  const exit = new Promise(resolve => {
    child.once('error', error => { fail(error); resolve(-1) })
    child.once('exit', code => { fail(Error('Chrome terminó: ' + code)); resolve(code) })
  })
  const [, , , input, output] = child.stdio
  input.on('error', fail)
  output.on('error', fail)
  output.setEncoding('utf8')
  output.on('data', chunk => {
    const parts = (buffer + chunk).split('\0')
    buffer = parts.pop()
    for (const part of parts) {
      const {id, result, error} = JSON.parse(part)
      const req = pending.get(id)
      if (!req) continue
      pending.delete(id)
      if (error) req.reject(Error(req.method + ': ' + error.message))
      else req.resolve(result)
    }
  })
  async function send(method, params = {}, sessionId) {
    if (stopped) throw stopped
    const id = ++serial
    const req = Promise.withResolvers()
    req.method = method
    pending.set(id, req)
    const timeout = setTimeout(() => req.reject(Error('Tiempo agotado: ' + method)), 25000)
    try {
      input.write(JSON.stringify({id, method, params, sessionId}) + '\0')
      return await req.promise
    } finally { clearTimeout(timeout); pending.delete(id) }
  }
  async function tab(url) {
    const {targetId} = await send('Target.createTarget', {url:'about:blank'})
    const {sessionId} = await send('Target.attachToTarget', {targetId, flatten:true})
    async function evaluate(expression) {
      const {result, exceptionDetails} = await send('Runtime.evaluate',
        {expression, awaitPromise:true, returnByValue:true}, sessionId)
      if (exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text)
      return result.value
    }
    evaluate.command = (method,params) => send(method,params,sessionId)
    await send('Page.navigate', {url}, sessionId)
    for (let i = 0; i < 200; i++) {
      await delay(30)
      if (await evaluate('location.origin') === url) return evaluate
    }
    throw Error('Chrome no cargó el origen de prueba')
  }
  try {
    await send('Browser.getVersion')
    return await work(tab, send, async () => { child.kill('SIGKILL'); await exit })
  } finally {
    const kill = setTimeout(() => child.kill('SIGKILL'), 8000)
    try {
      if (!stopped) await send('Browser.close')
      if (await exit !== 0) throw stopped
    } finally {
      if (!stopped) child.kill('SIGKILL')
      await exit
      clearTimeout(kill)
    }
  }
}
