import { buildCharacterFromDraft, validateDraftStructure, type DraftIssue } from './build.ts'
import type { CharacterDraft } from './draft'
import type { Step } from './temporary'
import { calculateCharacterStats } from '../../domain/uroboros/rules/character-stats.ts'

export const attributes = {strength:'Fuerza',dexterity:'Destreza',vitality:'Vitalidad',
  intelligence:'Inteligencia',wisdom:'Sabiduría',energy:'Energía'}
export const xp = {totalXp:'Experiencia total',availableXp:'Experiencia disponible',
  ethicsXp:'Experiencia de ética',mentalityXp:'Experiencia de mentalidad',styleXp:'Experiencia de estilo'}
export const protections = {fire:'Fuego',water:'Agua',light:'Luz',arcane:'Arcano',earth:'Tierra',wind:'Viento',darkness:'Oscuridad'}
export const modifiers = {
  penalty:'Penalización',maxHealthBonus:'Bono de PV',maxHealthReduction:'Reducción de PV',
  maxHealthMultiplier:'Multiplicador de PV',maxManaBonus:'Bono de PM',maxManaReduction:'Reducción de PM',
  maxManaMultiplier:'Multiplicador de PM',initiativeBonus:'Bono de iniciativa',initiativeReduction:'Reducción de iniciativa',
  dodgeEquipmentBonus:'Bono de esquiva por equipo',dodgeTemporaryBonus:'Bono temporal de esquiva',dodgeReduction:'Reducción de esquiva',
}
const groups: Record<Exclude<Step,'review'>,string[]> = {
  identity:['identity','racialTraits'],attributes:['attributes'],progression:['progression','money'],
  equipment:['equipment','inventory'],abilities:['talents','miracles','masteries'],
  combat:['combat','resources','ruleModifiers','stats'],
}
export const numericKeys = new Set([...Object.keys(xp),...Object.keys(protections),...Object.keys(modifiers),
  'money','value','tier','impact','durability','quantity','equippedQuantity','physicalProtection','current'])
export function parseDecimal(input:string) {
  const clean=input.trim().replace(',','.')
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean)) return
  const n=Number(clean)
  if(Math.abs(n)>Number.MAX_SAFE_INTEGER || (n===0 && /[1-9]/.test(clean))) return
  return n || 0
}
export function fillZeros(draft:CharacterDraft){
  const next=structuredClone(draft)
  for(const key of Object.keys(xp) as (keyof typeof xp)[]){
    if(next.progression[key]===null || next.progression[key]==='') next.progression[key]=0
  }
  if(next.money===null || next.money==='') next.money=0
  return next
}
export type State='pending'|'error'|'warning'|'complete'
export function inspectDraft(draft:CharacterDraft,id:string){
  const normalized=structuredClone(draft)
  const missing=new Set<string>()
  // Los únicos objetos recorridos son borradores del editor o recuperados por decode.
  function visit(value:object,path=''){
    for(const [key,item] of Object.entries(value)){
      const field=Array.isArray(value)?path+'['+key+']':path?path+'.'+key:key
      if(item!==null && typeof item==='object') visit(item,field)
      else if(item===null || item==='') missing.add(field)
      else if(numericKeys.has(key) && typeof item==='string' && !(key==='current' && item==='maximum')){
        const parsed=parseDecimal(item)
        if(parsed!==undefined) Reflect.set(value,key,parsed)
      }
    }
  }
  visit(normalized)
  const result=buildCharacterFromDraft(normalized,id)
  const issues:DraftIssue[]=[...result.issues]
  // La fábrica corta ante errores de estructura. Una copia de diagnóstico permite
  // comprobar los demás apartados sin asignar valores al borrador ni publicarlos.
  const probe=structuredClone(normalized)
  const invalid=new Set<string>()
  for(const issue of result.issues){
    if(issue.kind!=='structure') continue
    const keys=issue.path.replace(/\[(\d+)\]/g,'.$1').split('.')
    const key=keys.pop()!
    const parent=keys.reduce<object>((obj,k)=>Reflect.get(obj,k),probe)
    if(!parent || !Object.hasOwn(parent,key)) continue
    invalid.add(issue.path)
    Reflect.set(parent,key,numericKeys.has(key)?0:'')
  }
  const calculationBlocked=[...invalid].some(p=>/^attributes\.\w+\.value$|^ruleModifiers\./.test(p))
  if(invalid.size){
    const checked=buildCharacterFromDraft(probe,id)
    for(const issue of checked.issues){
      if(invalid.has(issue.path) || (calculationBlocked && /^(resources|stats)\./.test(issue.path))) continue
      if(issue.code==='EQUIPPED' && invalid.has(issue.path.replace('equippedQuantity','quantity'))) continue
      issues.push(issue)
    }
  }
  const validated=calculationBlocked?undefined:validateDraftStructure(probe,id)
  const stats=validated?.valid?calculateCharacterStats(validated.value):undefined
  const checks:Partial<Record<Step,State>>={}
  const byStep:Partial<Record<Step,DraftIssue[]>>={}
  for(const [step,roots] of Object.entries(groups)){
    const list=issues.filter(i=>roots.includes(i.path.split(/[.[]/)[0]))
    const errors=list.filter(i=>i.severity==='error')
    const s=step as Step
    byStep[s]=list
    checks[s]=errors.some(i=>!missing.has(i.path))?'error':errors.length?'pending':
      s==='combat' && calculationBlocked?'pending':list.length?'warning':'complete'
  }
  return {checks,byStep,missing,stats,result}
}
