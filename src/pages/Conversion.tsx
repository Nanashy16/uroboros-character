import { useLayoutEffect, useRef, useState } from 'react'
import type { createSession } from '../application/session'
import { position } from '../domain/uroboros/objects'
import { limits } from '../application/exchange/format'
import type { Character } from '../domain/uroboros/character'
import { convert, pieces, type Choice } from '../features/character/conversion'

export type BeginConversion = ReturnType<typeof createSession>['conversionEditor']
type Review = {
  base: Character
  choices: Choice[]
  verify: NonNullable<ReturnType<BeginConversion>>
  commit?: (choices: Choice[]) => boolean
  error?: string
}

export default function Conversion({base,ready,begin}: {base:Character,ready:boolean,begin:BeginConversion}) {
  const [review,set] = useState<Review>()
  const dialog = useRef<HTMLDialogElement>(null)
  const ticket = useRef(0)
  const sources = pieces(base)
  const candidate = review && convert(review.base,review.choices)
  const stale = review && (!ready || review.base !== base)

  useLayoutEffect(() => {
    if (review && !dialog.current?.open) dialog.current?.showModal()
  },[review])

  function open() {
    const verify = begin()
    if (!verify) return
    set({base,verify,choices:sources.map(() => ({source:'',newId:crypto.randomUUID()}))})
  }
  function change(index:number,patch:Partial<Choice>) {
    if (review) set({...review,choices:review.choices.map((c,i) => i===index ? {...c,...patch} : c)})
  }
  function close() {
    ticket.current++
    dialog.current?.close()
    set(undefined)
  }
  async function verify(file?: File) {
    if (!review) return
    const token = ++ticket.current
    set({...review,commit:undefined,error:undefined})
    let commit: Review['commit']
    try {
      if (file && file.size <= limits.character)
        commit = review.verify(new Uint8Array(await file.arrayBuffer()))
    } catch { /* Una copia ilegible nunca habilita la conversión. */ }
    if (token === ticket.current) set(current => current && {...current,commit,
      error:commit ? undefined : 'Elige la copia individual V1 exacta de esta revisión.'})
  }
  function confirm() {
    if (!review?.commit || stale || typeof candidate !== 'object') return
    if (!window.confirm('¿Convertir esta ficha a V2? La copia V1 solo se podrá recuperar como ficha independiente.')) return
    try {
      if (review.commit(review.choices)) return close()
      set({...review,error:'La sesión cambió. Cancela y revisa de nuevo.'})
    } catch { set({...review,error:'La ficha resultante no se puede exportar. Se mantiene la original.'}) }
  }
  return <section className="dashboard-section stock inventory-form">
    <h2>Inventario V1</h2>
    <p>Para individualizar objetos, exporta primero esta ficha desde Ficha y conserva el JSON. La conversión es opcional.</p>
    <button data-convert className="add-item-button" disabled={!ready} onClick={open}>Revisar conversión a V2</button>
    {review && <dialog ref={dialog} aria-labelledby="convert-title" onCancel={e=>{
      e.preventDefault()
      if (!review.choices.some(c=>c.source || c.both) || window.confirm('¿Descartar la conciliación?')) close()
    }}>
      {review && <div className="inventory-form">
        <h2 id="convert-title">Convertir {review.base.identity.name}</h2>
        <label>Verificar copia individual V1<input type="file" accept=".json" onChange={e=>void verify(e.target.files?.[0])}/></label>
        <div role="status">{stale ? 'La base cambió. Cancela y revisa de nuevo.' :
          review.error ?? (review.commit && 'Copia verificada.')}</div>
        {!stale && sources.map(({slot,data},i)=><div className="inventory-form" key={slot}>
          <label>{position(slot)} · {data.name} · T{data.tier} · ID {data.id} · {'damage' in data ?
            'Impacto '+data.impact+' · Daño '+data.damage : 'Durabilidad '+data.durability}
            <select value={review.choices[i].source} onChange={e=>change(i,{source:e.target.value})}>
              <option value="">Elige el origen</option>
              <option value="extra">Pieza adicional con ID nuevo</option>
              {slot==='secondaryHand' && sources[0].slot==='mainHand' && <option value="same">Misma arma a dos manos</option>}
              {base.inventory.flatMap((row,n)=>['reserved','free'].map(mode=>
                <option key={mode+n} value={mode+':'+n}>{mode==='reserved'?'Equipada':'Libre'} · #{n+1} {row.name} · {row.id} · {row.equippedQuantity}/{row.quantity} equipadas</option>))}
            </select>
          </label>
          {'impact' in data && sources.filter(p=>'impact' in p.data).length===1 &&
            <label><input type="checkbox" checked={!!review.choices[i].both}
              onChange={e=>change(i,{both:e.target.checked})}/>Ocupa ambas manos</label>}
        </div>)}
        <div role="status">{typeof candidate==='string' ? candidate : candidate &&
          <>Resultado · {candidate.inventory.length} filas · {candidate.equipment.assignments.length} asignaciones
            <ul>{candidate.inventory.map(row=><li key={row.id}>{row.name} × {row.quantity} · {row.kind==='lot' ?
              row.equippedQuantity+' reservadas' : candidate.equipment.assignments.find(a=>a.itemId===row.id)?.slots.map(position).join(' + ')} · {row.id}</li>)}</ul>
          </>}</div>
        <button onClick={close}>Cancelar</button>
        <button disabled={!!stale || !review.commit || typeof candidate!=='object'} onClick={confirm}>Confirmar conversión</button>
      </div>}
    </dialog>}
  </section>
}
