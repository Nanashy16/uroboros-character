import { createEmptyDraft } from '../../src/application/creation/draft.ts'
import { buildCharacterFromDraft } from '../../src/application/creation/build.ts'

export function draft(hp = 9) {
  const d = createEmptyDraft('transcription')
  d.identity = { name:'Luz', race:'Elfa', ethics:'A', mentality:'B', style:'C' }
  for (const a of Object.values(d.attributes)) a.value = 3
  for (const key of Object.keys(d.progression)) d.progression[key] = 0
  d.progression.availableXp = 15
  d.money = 4.5
  d.resources.health.current = hp
  d.resources.mana.current = 'maximum'
  d.combat.physicalProtection = 2
  for (const key of Object.keys(d.combat.magicalProtection)) d.combat.magicalProtection[key] = 0
  d.inventory.push({id:'i', name:'Ámbar', category:'Objetos Varios', quantity:2, equippedQuantity:1})
  d.miracles.push({id:'manual:m',name:'Aura',source:'Máster'})
  return d
}

export const character = (id,hp) => buildCharacterFromDraft(draft(hp),id).character
