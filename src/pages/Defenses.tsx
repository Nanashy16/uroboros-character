import type { Dispatch } from 'react'
import type { CharacterAction } from '../features/character/character-actions'
import { useLayoutEffect, useRef, useState } from 'react'
import { isV2, type Character } from '../domain/uroboros/character'
import type { Armor, Instance } from '../domain/uroboros/equipment'
import { position } from '../domain/uroboros/objects'
import { fields, types, values, status } from '../features/character/defenses'
import { prepareInventory, type InventoryCommit, type Movement } from '../features/character/inventory'
import ProtectionSummary from '../components/ProtectionSummary'

type Piece = {id:string, armor?:Armor, unit?:Instance, slot?:string}
type Draft = Piece & {base:Character, apply:InventoryCommit, place:boolean, target:string,
  current:string, details:string[], name:string, tier:string}
const number = (v:string) => /^\d+(?:[.,]\d+)?$/.test(v) ? Number(v.replace(',','.')) : NaN

export default function Defenses({character,ready,editor,dispatch}:{
  character:Character,ready:boolean,editor:()=>InventoryCommit,dispatch:Dispatch<CharacterAction>
}) {
  const [draft,set]=useState<Draft>()
  const [notice,say]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  const origin=useRef<HTMLButtonElement|null>(null)
  const heading=useRef<HTMLHeadingElement>(null)
  const slots=new Map('assignments' in character.equipment ?
    character.equipment.assignments.map(a=>[a.itemId,a.slots[0]]) : [])
  const pieces:Piece[]=isV2(character) ? character.inventory.flatMap(unit=>
    unit.kind==='instance' && !unit.weapon && (unit.defense || !slots.has(unit.id)) ?
      [{id:unit.id,unit,armor:unit.defense,slot:slots.get(unit.id)}] : []) :
    ('armor' in character.equipment ? character.equipment.armor.map(armor=>({armor,id:armor.id})) : [])
  const occupied=pieces.filter(p=>p.slot)
  let free=0
  while (occupied.some(p=>p.slot==='armor:'+free)) free++
  const open=!!draft
  useLayoutEffect(()=>{
    if (open) dialog.current?.showModal()
    else if (origin.current) {
      const button=origin.current
      origin.current=null
      if (button.isConnected && !button.disabled) button.focus()
      else heading.current?.focus()
    }
  },[open])
  function begin(button:HTMLButtonElement,p:Piece,place=false) {
    origin.current=button
    set({...p,place,base:character,apply:editor(),target:'',details:values(p.unit),
      current:String(p.armor?.durability ?? ''),name:p.armor?.name ?? p.unit?.name ?? '',
      tier:String(p.armor?.tier ?? p.unit?.tier ?? '')})
  }
  function send(move:Movement,apply=editor()) {
    const result=prepareInventory(character,move)
    if (result.error) return say(result.error)
    say(apply(move,true) ? 'Cambio enviado al autoguardado.' : 'La sesión cambió. Revisa la pieza.')
    set(undefined)
  }
  const move:Movement|undefined=draft && (draft.place ? {kind:'Colocar',id:draft.id,slot:draft.target} :
    draft.unit ? {kind:'Protección',id:draft.id,current:number(draft.current),details:draft.details,
      name:draft.name,tier:number(draft.tier)} : {kind:'Durabilidad',id:draft.id,current:number(draft.current)})
  const error=draft && move && (draft.base!==character || !ready ? 'La ficha cambió o está guardando. Cancela y vuelve a abrir.' :
    prepareInventory(character,move).error)
  const other=occupied.find(p=>p.slot===draft?.target)
  return <section className="dashboard-section stock defenses">
    <h2 tabIndex={-1} ref={heading}>Durabilidad de armaduras y protecciones</h2>
    <ProtectionSummary character={character}/>
    <p>{isV2(character) ? 'Para añadir una protección, individualiza una unidad libre del inventario y define sus datos aquí. Las posiciones son genéricas y no ocupan manos automáticamente.' :
      'V1 permite ajustar la durabilidad. Para gestionar posiciones y propiedades utiliza la conversión voluntaria.'}</p>
    <p role="status">{notice}</p>
    <div className="equipment-grid">{pieces.map(p=>{
      const {id,armor,unit,slot}=p
      const details=values(unit)
      return <article className="equipment-card" key={id}>
        <h3>{armor?.name ?? unit?.name} {armor && 'T'+armor.tier}</h3>
        <p>ID {id} · {slot ? position(slot) : unit ? 'En inventario' : 'Equipada'}</p>
        {armor && <>
          <p>{details[0] || 'Tipo sin indicar'} · Física {details[2] || '?'} · Mágica {details[3] || '?'} · Pn {details[4] || '?'}</p>
          <p className="durability-value">Durabilidad: {armor.durability} / {details[1] || 'máximo desconocido'} · {status(armor.durability,details)}</p>
          <div className="equipment-controls">{[-5,-1,1,5].map(delta=>
            <button key={delta} aria-label={(delta<0?'Desgastar ':'Reparar ')+Math.abs(delta)+' · '+id}
              aria-disabled={!!unit && !ready} onClick={e=>{
                if (e.detail>=2 || (delta<0 && armor.durability===0)) return
                const adjustment={kind:'Durabilidad' as const,id,current:Math.max(0,armor.durability+delta)}
                if (!unit) dispatch({type:'INVENTORY',base:character,move:adjustment,confirmed:true})
                else if (ready) send(adjustment)
              }}>{delta>0?'+':''}{delta}</button>)}</div>
        </>}
        <div className="defense-actions">
          <button aria-disabled={!ready} onClick={e=>ready && begin(e.currentTarget,p)}>{!armor?'Definir protección':unit?'Editar protección':'Ajustar durabilidad'}</button>
          {unit && armor && <button aria-disabled={!ready} onClick={e=>!ready ? undefined : slot ?
            send({kind:'Liberar',id,amount:1}) : begin(e.currentTarget,p,true)}>{slot?'Retirar pieza':'Equipar pieza'}</button>}
        </div>
      </article>
    })}</div>
    {draft && move && <dialog ref={dialog} aria-labelledby="def-title" onCancel={()=>set(undefined)}>
      <form className="inventory-form" onSubmit={e=>{
        e.preventDefault()
        if (!error) send(move,draft.apply)
      }}>
        <h2 id="def-title">{draft.place?'Equipar':'Ajustar'} · {draft.name} · ID {draft.id}</h2>
        {draft.place ? <>
          <label>Posición<select value={draft.target} onChange={e=>set({...draft,target:e.target.value})}>
            <option value="">Elige una posición</option>
            <option value={'armor:'+free}>{position('armor:'+free)} · Libre</option>
            {occupied.map(p=><option key={p.id} value={p.slot}>{position(p.slot!)} · {p.armor?.name} · {p.id}</option>)}
          </select></label>
          {other && <p role="alert">Se retirará {other.armor?.name} · ID {other.id}. Permanecerá en el inventario.</p>}
        </> : <>
          <label>Durabilidad actual<input inputMode="decimal" value={draft.current} onChange={e=>set({...draft,current:e.target.value})}/></label>
          {draft.unit && <>
            <label>Nombre<input value={draft.name} onChange={e=>set({...draft,name:e.target.value})}/></label>
            <label>Tier<input inputMode="decimal" value={draft.tier} onChange={e=>set({...draft,tier:e.target.value})}/></label>
            <p>Deja en blanco los datos desconocidos. Indica máximo 0 solo para un cero nominal documentado. La protección mágica no se reparte entre escuelas.</p>
            {fields.map((field,i)=>{
              const change=(v:string)=>set({...draft,details:draft.details.map((a,j)=>i===j?v:a)})
              return <label key={field}>{field}{i===0 ?
                <select value={draft.details[i]} onChange={e=>change(e.target.value)}>
                  <option value="">Sin indicar</option>{types.map(t=><option key={t}>{t}</option>)}
                </select> : <input inputMode="decimal" value={draft.details[i]} onChange={e=>change(e.target.value.replace(',','.'))}/>}</label>
            })}
          </>}
        </>}
        {error && <p role="alert">{error}</p>}
        <button type="button" onClick={()=>set(undefined)}>Cancelar</button>
        <button type="submit" disabled={!!error}>{other?'Confirmar sustitución':'Confirmar'}</button>
      </form>
    </dialog>}
  </section>
}
