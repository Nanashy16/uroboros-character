import { useState } from 'react'
import type { CharacterAttributes } from '../domain/uroboros/attributes'
import { labels, references } from '../domain/uroboros/weapon-reference'

type Props = {
  attributes: CharacterAttributes
  mode: 'consulta' | 'arma' | 'lote' | 'manos'
  copy?: (fields: { name: string, tier: string, damage: string, category: string }) => void
  grip?: (slot: string) => void
}

export default function WeaponReference({attributes,mode,copy,grip}: Props) {
  const [open,setOpen]=useState(false)
  const [index,select]=useState(0)
  const [tier,setTier]=useState(0)
  const options=mode==='arma'||mode==='manos' ? references.filter(r=>r.stats.length) : references
  const {name,spaces,stats,rule,rows}=options[index]
  const [damage,price]=rows[tier]
  const ammo=!stats.length
  return <details className="weapon-reference" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>{mode==='consulta' ? 'Tablas de armas y munición · VLatest' : 'Consultar tablas T0–T10'}</summary>
    {open && <div className="inventory-form">
      <label>Familia de referencia
        <select value={index} onChange={e=>select(Number(e.target.value))}>
          {options.map((r,i)=><option key={r.name} value={i}>{r.name}</option>)}
        </select>
      </label>
      <label>Tier de referencia
        <select value={tier} onChange={e=>setTier(Number(e.target.value))}>
          {rows.map((_,i)=><option key={i} value={i}>T{i}</option>)}
        </select>
      </label>
      <div aria-live="polite">
        <strong>{name} T{tier} · {ammo?'Daño adicional':'Daño'} {damage}</strong>
        <p>{price} · {spaces.toLocaleString('es-ES')} {spaces===1?'espacio':'espacios'} · {ammo?'Munición':spaces===2?'Ambas manos':'Una mano'}</p>
        {!ammo && <p>Impacto · Elige un atributo · {stats.map(key=>labels[key]+' ('+attributes[key].value+')').join(' / ')}</p>}
        <p>{rule}</p>
      </div>
      {stats.includes('strength') && <small>Cada punto de Fuerza aporta +1 al impacto con las armas aplicables. Comprueba si ya está incluido en el valor manual.</small>}
      {copy && <>
        <small>Solo cambia el borrador. Se copian nombre, tier y categoría{mode==='arma'?' y el daño. El impacto sigue siendo manual.':'. La cantidad se indica aparte.'}</small>
        <button type="button" onClick={()=>copy({name,tier:String(tier),damage,category:ammo?'Munición':'Armas'})}>Copiar al borrador</button>
      </>}
      {grip && (spaces===2 ?
        <button type="button" onClick={()=>grip('mainHand+secondaryHand')}>Seleccionar ambas manos</button> :
        <>
          <button type="button" onClick={()=>grip('mainHand')}>Seleccionar mano principal</button>
          <button type="button" onClick={()=>grip('secondaryHand')}>Seleccionar mano secundaria</button>
        </>)}
      {mode==='consulta' && <table>
        <caption>{name} · Todos los tiers</caption>
        <thead><tr><th>Tier</th><th>Daño</th><th>Precio</th></tr></thead>
        <tbody>{rows.map(([d,p],i)=><tr key={i} className={i===tier?'selected-tier':''}>
          <th scope="row">T{i}</th><td>{d}</td><td>{p}</td>
        </tr>)}</tbody>
      </table>}
    </div>}
  </details>
}
