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
// Comparamos los dígitos decimales con la representación que se guardaría.
// String puede usar notación científica para números muy pequeños.
function decimalSignature(text:string){
  const [mantissa,exponent='0']=text.replace(/^[+-]/,'').split('e')
  const [whole,fraction='']=mantissa.split('.')
  const digits=(whole+fraction).replace(/^0+/,'')
  if(!digits) return '0'
  let end=digits.length
  while(digits[end-1]==='0') end--
  return digits.slice(0,end)+'e'+(digits.length-fraction.length+Number(exponent))
}

type Conversion = {value:number} | {code:string;message:string}
function convert(input:string,key:string):Conversion {
  const clean=input.trim().replace(',','.')
  const integer=key==='quantity'||key==='equippedQuantity'
  const format={
    code:'INVALID_NUMBER',
    message:key==='quantity'?'Introduce un entero positivo, por ejemplo 2.':
      key==='equippedQuantity'?'Introduce un entero entre cero y la cantidad total.':
      key==='current'?'Introduce un valor desde cero o elige el máximo.':
      key==='durability'?'Introduce una durabilidad igual o superior a cero.':
      'Introduce un número, por ejemplo 2,5.',
  }
  if(!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(clean)) return format
  if(integer && /[1-9]/.test(clean.split('.')[1]??'')) return format
  const n=Number(clean)
  if(Math.abs(n)>Number.MAX_SAFE_INTEGER || decimalSignature(clean)!==decimalSignature(String(n))){
    return {code:'PRECISION',message:integer?'El entero supera el rango seguro. Reduce la cantidad.':
      'El valor perdería precisión. Usa menos cifras o un valor de menor magnitud.'}
  }
  return {value:n || 0}
}

export function parseDecimal(input:string) {
  const parsed=convert(input,'')
  return 'value' in parsed?parsed.value:undefined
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
  const failures=new Map<string,{code:string;message:string}>()
  // Los únicos objetos recorridos son borradores del editor o recuperados por decode.
  function visit(value:object,path=''){
    for(const [key,item] of Object.entries(value)){
      const field=Array.isArray(value)?path+'['+key+']':path?path+'.'+key:key
      if(item!==null && typeof item==='object') visit(item,field)
      else if(item===null || item==='') missing.add(field)
      else if(numericKeys.has(key) && typeof item==='string' && !(key==='current' && item==='maximum')){
        const parsed=convert(item,key)
        if('value' in parsed) Reflect.set(value,key,parsed.value)
        else failures.set(field,parsed)
      }
    }
  }
  visit(normalized)
  const result=buildCharacterFromDraft(normalized,id)
  for(const issue of result.issues){
    const failure=failures.get(issue.path)
    if(failure) Object.assign(issue,failure)
  }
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
  if(calculationBlocked){
    // Sin máximos fiables se omite solo el límite superior.
    for(const key of ['health','mana'] as const){
      const current=normalized.resources[key].current
      if(typeof current==='number' && current<0) issues.push({
        path:'resources.'+key+'.current',code:'RESOURCE_RANGE',kind:'functional',severity:'error',
        message:'El valor actual no puede ser negativo.',
      })
    }
  }
  if(invalid.size){
    const checked=buildCharacterFromDraft(probe,id)
    for(const issue of checked.issues){
      if(invalid.has(issue.path) || (calculationBlocked && /^(resources|stats)\./.test(issue.path))) continue
      if(issue.code==='EQUIPPED' && invalid.has(issue.path.replace('equippedQuantity','quantity'))){
        const index=Number(issue.path.match(/\d+/)?.[0])
        const equipped=normalized.inventory[index]?.equippedQuantity
        if(typeof equipped!=='number' || (Number.isSafeInteger(equipped) && equipped>=0)) continue
      }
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
  return {checks,byStep,missing,stats,result,normalized}
}
