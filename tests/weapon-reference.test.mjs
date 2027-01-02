import test from 'node:test'
import assert from 'node:assert/strict'
import { references } from '../src/domain/uroboros/weapon-reference.ts'

test('VLatest · 176 armas y 11 proyectiles con tiradas y precios de referencia',()=>{
  assert.equal(new Set(references.map(r=>r.name)).size,17)
  assert.deepEqual(references.map(r=>r.spaces),[1,2,1,2,1,2,1,2,0.5,2,2,1,2,1,1,2,0.1])
  for(const r of references){
    assert.equal(r.rows.length,11)
    assert.equal(r.stats.length===0,r.name==='Proyectil')
    for(const [damage,price] of r.rows){
      assert.match(price,/^\d+ m[opc](, \d+ m[opc]){0,2}$/)
      assert.match(damage,r.stats.length ? /^(\d+ \+ \d+d\d+|\d+d\d+ \+ \d+)$/ : /^\d+$/)
    }
  }
  assert.deepEqual(references[3].rows[6],['29 + 5d12','4 mo, 50 mc'])
  assert.deepEqual(references[8].stats,['dexterity','intelligence'])
  assert.deepEqual(references[15].rows[10],['7d12 + 83','43 mo, 86 mp, 10 mc'])
  assert.deepEqual(references[16].rows[0],['2','10 mc'])
})
