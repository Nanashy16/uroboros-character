// Ejecutar cada perfil en un proceso Node independiente desde la raíz.
import { readFileSync } from 'node:fs'
import { serialize, deserialize } from '../../../src/application/exchange/codec.ts'
import { limits } from '../../../src/application/exchange/format.ts'
import { scan } from '../../../src/application/exchange/tokens.ts'

const profile = process.argv[2]
const doc = JSON.parse(readFileSync(new URL('full.json', import.meta.url)))
const c = doc.records[0].character
if (profile === 'list') {
  c.identity.biography = 'x'.repeat(262144)
  c.inventory = Array.from({ length: 10000 }, (_, i) => ({ ...c.inventory[0], id: String(i) }))
} else if (profile === 'records') {
  doc.kind = 'collection'
  doc.records = Array.from({ length: 1000 }, (_, i) => ({
    ...doc.records[0], character: { ...c, id: String(i) },
  }))
} else if (profile === 'dense') {
  doc.kind = 'collection'
  c.talents = Array.from({ length: 500000 }, (_, i) => ({ id: String(i), name: 'X' }))
} else if (profile === 'character' || profile === 'collection') {
  doc.kind = profile
  c.identity.biography = ''
  c.identity.biography = 'x'.repeat(limits[profile] - Buffer.byteLength(JSON.stringify(doc)))
} else if (profile !== 'full') throw Error('Perfil desconocido')

const start = performance.now()
const bytes = serialize(doc)
const written = performance.now()
const result = deserialize(bytes)
const end = performance.now()
const peak = process.resourceUsage().maxRSS
console.log(profile, bytes.length, scan(new TextDecoder().decode(bytes)).nodes,
  (written - start).toFixed(2), (end - written).toFixed(2), (peak / 1024).toFixed(1), result.notices.length)
