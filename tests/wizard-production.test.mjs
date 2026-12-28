import test from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'vite'
import { previewKey } from '../src/application/creation/temporary.ts'

test('Producción · solo la aplicación principal y sin módulo de previsualización',async()=>{
  const result=await build({build:{write:false},logLevel:'error'})
  const files=result.output
  assert.ok(files.some(f=>f.fileName==='index.html'))
  assert.ok(!files.some(f=>f.fileName==='creacion.html'))
  assert.ok(files.some(f=>f.type==='chunk' && Object.keys(f.modules).some(m=>m.endsWith('/features/creation/CharacterCreation.tsx'))))
  for(const file of files){
    if(file.type==='chunk')assert.ok(!Object.keys(file.modules).some(m=>m.endsWith('/features/creation/preview.tsx') || m.includes('/tests/')))
    assert.ok(!String(file.code??file.source).includes(previewKey))
  }
})
