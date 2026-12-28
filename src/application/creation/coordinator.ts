import { validateCharacterRecord } from '../persistence/validation/validate-record.ts'
import type { createSession } from '../session'
import type { CreationPort, CreationResult } from './transition'
import { createCharacterId } from './draft.ts'
import { inspectDraft } from './editor.ts'
import { openScopedDraft, type Attempt } from './temporary.ts'

export const productionKey='uroboros.characterCreation.draft.v1'
type Session=ReturnType<typeof createSession>
type Access=Parameters<typeof openScopedDraft>[0]

export function compatible(a:Attempt['origin'], b:Attempt['origin']){
  if(a.kind!==b.kind) return false
  if(a.kind==='selected') return b.kind==='selected' && a.id===b.id && a.revision===b.revision
  if(a.kind==='orphan') return b.kind==='orphan' && a.id===b.id
  return a.kind!=='preview'
}

export function beginCreation(session:Session, port:CreationPort, access:Access){
  const storage=openScopedDraft(access,productionKey)
  const {recovery}=storage
  const id=recovery.kind==='ready'?recovery.attempt.id:createCharacterId()
  const capture=session.captureCreation(id,port)
  if(!capture) return
  const {origin}=capture
  let confirm=capture.confirm
  let busy=false
  let terminal=false
  async function submit(a:Attempt, allowMemory:boolean):Promise<CreationResult|{status:'memory'|'collision'}>{
    if(busy || terminal || a.uncertain || a.id!==id || !compatible(a.origin,origin)) return {status:'blocked',id}
    const report=inspectDraft(a.draft,id)
    if(!report.result.ok) return {status:'invalid',id,issues:report.result.issues}
    busy=true
    try {
      // Antes de escribir, dejar una señal que sobreviva a una recarga de la pestaña.
      const marked=storage.save({...a,uncertain:true})
      if(storage.issue) return {status:'collision'}
      if(!marked && !allowMemory) return {status:'memory'}
      let result:CreationResult
      try { result=await confirm(report.normalized) }
      catch { result={status:'uncertain',id,matchingSelection:null} }
      terminal=['created','uncertain','closed'].includes(result.status)
      if(!terminal) storage.save(a)
      return result
    } finally {busy=false}
  }
  // Una lectura compatible no acredita la autoría. Nunca invocar commit desde aquí.
  async function inspect(a:Attempt){
    if(a.id!==id || busy) return 'conflict'
    try {
      const {record,active,retired}=await port.inspect(id)
      if(retired) return 'retired'
      if(!record) return active===id?'conflict':'absent'
      const {result}=inspectDraft(a.draft,id)
      if(!result.ok || !validateCharacterRecord(record).valid || record.revision!==1 ||
         record.deletedAt!==null || record.createdAt!==record.updatedAt ||
         JSON.stringify(record.character)!==JSON.stringify(result.character)) return 'conflict'
      return active===id?'match':'inactive'
    } catch {return 'unreadable'}
  }

  async function openExisting(a:Attempt){
    if(await inspect(a)!=='match') return false
    await session.recover()
    const state=session.snapshot()
    return state.status==='saved' && state.character?.id===id && await inspect(a)==='match'
  }

  async function reviewAgain(a:Attempt){
    if(a.origin.kind==='preview' || await inspect(a)!=='absent') return
    // Revalidar incluso después de una respuesta perdida. No descartar cambios locales.
    if(session.hasChanges()) return
    await session.recover()
    const next=session.captureCreation(id,port)
    if(!next || !compatible(next.origin,origin) || await inspect(a)!=='absent') return
    confirm=next.confirm
    terminal=false
    return {...a,origin:next.origin,uncertain:false}
  }
  return {id,origin,storage,submit,inspect,openExisting,reviewAgain,retry:session.retry,
    snapshot:session.snapshot}
}
export type Coordinator=NonNullable<ReturnType<typeof beginCreation>>
