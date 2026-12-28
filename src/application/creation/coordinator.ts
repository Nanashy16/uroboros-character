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
  const {origin,confirm}=capture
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
  return {id,origin,storage,submit,inspect:()=>port.inspect(id),retry:session.retry,
    recover:session.recover, snapshot:session.snapshot}
}
export type Coordinator=NonNullable<ReturnType<typeof beginCreation>>
