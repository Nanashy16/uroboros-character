import { visibleRows, position } from '../domain/uroboros/objects'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Character } from '../domain/uroboros/character'
import type { InventoryItem, Property } from '../domain/uroboros/equipment'
import { prepareInventory, validCounts, type InventoryCommit, type Movement } from '../features/character/inventory'

const actions = ['Editar', 'Incrementar', 'Retirar', 'Equipar', 'Liberar', 'Consumir', 'Eliminar'] as const
const integer = (text: string) => /^\d+$/.test(text) ? Number(text) : NaN
type Draft = {
  base: Character, apply: InventoryCommit, origin: HTMLButtonElement, old?: InventoryItem,
  properties: Property[], initialProperties: Property[]
  notes: string, initialNotes: string, slot: string, newId: string
  kind: Movement['kind'], id: string, name: string, category: string, tier: string, units: string
}

function movement(d: Draft): Movement {
  const { kind, id, name, category, tier, units } = d
  switch (kind) {
    case 'Individualizar':
      return { kind, id, newId:d.newId, notes:d.notes, properties:d.properties }
    case 'Asignar':
      return { kind, id, slots:d.slot.split('+') }
    case 'Añadir':
    case 'Editar':
      return { kind, id, name, category, notes:d.notes, properties:d.properties, quantity: integer(units),
        tier: tier === '' ? undefined : tier === String(d.old?.tier) ? d.old?.tier : integer(tier) }
    case 'Consumir':
    case 'Eliminar':
      return { kind, id }
    default:
      return { kind, id, amount: integer(units) }
  }
}

function counts(row: InventoryItem) {
  return validCounts(row)
    ? 'Total ' + row.quantity + ' · Equipadas ' + row.equippedQuantity + ' · Disponibles ' + (row.quantity - row.equippedQuantity)
    : 'Cantidades históricas incompatibles · Total ' + row.quantity + ' · Equipadas ' + row.equippedQuantity
}

export default function Inventory({ character, ready, editor }: {
  character: Character, ready: boolean, editor: () => InventoryCommit
}) {
  const [query, search] = useState('')
  const [category, filter] = useState('')
  const [draft, setDraft] = useState<Draft>()
  const [notice, announce] = useState('')
  const add = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const inventory = visibleRows(character)
  const assignments = 'assignments' in character.equipment ? character.equipment.assignments : undefined
  const occupied = new Map(assignments?.map(a => [a.itemId,a.slots.map(position).join(' + ')]))
  const details = new Map(character.inventory.map(i => [i.id,i]))
  const selected = draft && details.get(draft.id)
  const instance = selected && 'kind' in selected && selected.kind === 'instance' ? selected : undefined
  const slots = instance?.weapon ? ['mainHand','secondaryHand','mainHand+secondaryHand'] :
    instance?.defense ? [instance.origins[0]?.startsWith('armor:') ? instance.origins[0] : 'armor:0'] : ['accessory:0','accessory:1','container:0']
  const keys = new Map<string, number>()
  const categories = [...new Set(['Objetos Varios', 'Armas', 'Armaduras', ...inventory.map(i => i.category)])]
  const rows = inventory.map(i => {
    const n = keys.get(i.id) ?? 0
    keys.set(i.id, n + 1)
    return { row: i, key: i.id + ':' + n }
  }).filter(({ row: i }) => (!category || category === i.category) &&
    i.name.toLowerCase().includes(query.trim().toLowerCase()))
  const move = draft && movement(draft)
  const result = draft && move && prepareInventory(draft.base, move)
  const editing = move?.kind === 'Editar' || move?.kind === 'Añadir'
  const stale = draft && (!ready || draft.base !== character)

  useLayoutEffect(() => {
    if (draft && !dialog.current?.open) {
      dialog.current?.showModal()
      dialog.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus()
    }
  }, [draft])

  function open(origin: HTMLButtonElement, kind: Movement['kind'], old?: InventoryItem) {
    if (!ready) return announce('Espera a que el personaje esté guardado.')
    announce('')
    const detail = old && details.get(old.id)
    const notes = detail && 'notes' in detail ? detail.notes ?? '' : ''
    const properties = detail && 'properties' in detail ? detail.properties ?? [] : []
    setDraft({ properties, initialProperties:properties, notes, initialNotes:notes, slot:'', newId:crypto.randomUUID(), origin, kind, old, base: character, apply: editor(), id: old?.id ?? crypto.randomUUID(),
      name: old?.name ?? '', category: old?.category ?? (category || 'Objetos Varios'),
      tier: old?.tier?.toString() ?? '', units: kind === 'Editar' ? String(old?.quantity) : '1' })
  }

  function cancel() {
    if (draft && (draft.properties !== draft.initialProperties || draft.notes !== draft.initialNotes || draft.slot || draft.name !== (draft.old?.name ?? '') ||
      draft.category !== (draft.old?.category ?? (category || 'Objetos Varios')) ||
      draft.tier !== (draft.old?.tier?.toString() ?? '') ||
      draft.units !== (draft.kind === 'Editar' ? String(draft.old?.quantity) : '1')) &&
      !window.confirm('¿Descartar los cambios introducidos?')) return
    close()
  }

  function close() {
    dialog.current?.close()
    setDraft(undefined)
    const origin = draft?.origin
    const card = origin?.closest('article')
    const fallback = card?.querySelector('button')
    const neighbor = (card?.nextElementSibling?.matches('article') ? card.nextElementSibling :
      card?.previousElementSibling)?.querySelector('button')
    requestAnimationFrame(() => {
      const target = origin?.isConnected ? origin : fallback?.isConnected ? fallback : neighbor?.isConnected ? neighbor : add.current
      target?.focus()
    })
  }

  function submit() {
    if (!draft || !move || !result || stale || result.error) return
    const accepted = !!result.removal && window.confirm('¿Eliminar la fila «' + draft.old?.name +
      '» y todas sus unidades (' + draft.old?.quantity + ')? Esta acción no se puede deshacer.')
    if (result.removal && !accepted) return close()
    announce(draft.apply(move, accepted) ? 'Cambio enviado al autoguardado. Consulta el estado de guardado.' :
      'La sesión cambió. Vuelve a revisar el objeto.')
    close()
  }

  return <section className="dashboard-section stock inventory-form">
    <h2>Inventario · {rows.length} de {inventory.length}</h2>
    <p>{assignments ? 'V2 · Los lotes tienen reservas manuales. Cada pieza individual ocupa sus propias posiciones.' :
      'Las unidades equipadas son reservas manuales. No modifican las armas ni la armadura registradas.'}</p>
    <label>Buscar por nombre<input type="search" value={query} onChange={e => search(e.target.value)}/></label>
    <label>Filtrar por categoría<select value={category} onChange={e => filter(e.target.value)}>
      <option value="">Todas</option>
      {categories.filter(Boolean).map(c => <option key={c}>{c}</option>)}
    </select></label>
    <button ref={add} className="add-item-button" onClick={e => open(e.currentTarget,'Añadir')}>Añadir objeto</button>
    <div role="status">{notice}</div>
    {!rows.length && <p>{inventory.length ? 'Sin coincidencias. Revisa los filtros.' : 'Añade tu primer objeto personalizado.'}</p>}
     {rows.map(({row,key},index) => {
      const detail = details.get(row.id)
      const unit = detail && 'kind' in detail && detail.kind === 'instance' ? detail : undefined
      const available: Movement['kind'][] = unit ? ['Editar',row.equippedQuantity?'Liberar':'Asignar','Consumir','Eliminar'] :
        assignments ? [...actions.slice(0,-1),'Individualizar','Eliminar'] : [...actions]
      return <article className="equipment-card" key={key}>
      <h3>{row.name} {row.tier !== undefined && '· T' + row.tier}</h3>
      <span>{row.category} {assignments && (unit ? '· Pieza individual' : '· Lote')}</span>
      {unit && <p>{unit.notes} {occupied.get(row.id)}
        {unit.weapon && ' · '+unit.weapon.name+' · '+unit.weapon.damage}
        {unit.defense && ' · '+unit.defense.name+' · Durabilidad '+unit.defense.durability}</p>}
      {unit?.properties?.map(p=><p key={p.id}>{p.name} · {String(p.value)}</p>)}
      <p>{counts(row)}</p>
      <div className="inventory-action-group">
        {available.map(kind => <button key={kind} aria-label={kind + ' ' + row.name + ' · fila ' + (index + 1)}
          onClick={e => open(e.currentTarget, kind, row)}>{kind}</button>)}
      </div>
    </article>})}
    {draft && move && result && <dialog ref={dialog} aria-labelledby="stock-title"
      onCancel={e => { e.preventDefault(); cancel() }}>
      <form aria-describedby="stock-result" className="inventory-form" onSubmit={e => { e.preventDefault(); submit() }}>
        <h2 id="stock-title">{draft.kind} · {draft.old?.name ?? 'Objeto'}</h2>
        {draft.old && <div>{draft.old.category} · {counts(draft.old)}</div>}
        {editing && <>
          <label>Nombre<input type="text" value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})}/></label>
          <label>Categoría<input list="stock-categories" value={draft.category} onChange={e => setDraft({...draft,category:e.target.value})}/></label>
          <datalist id="stock-categories">{categories.map(c => <option key={c} value={c}/>)}</datalist>
          <label>Tier opcional<input inputMode="numeric" value={draft.tier} onChange={e => setDraft({...draft,tier:e.target.value})}/></label>
        </>}
        {(draft.kind === 'Individualizar' || (instance && editing)) &&
          <>
            <label>Notas individuales<textarea value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
            {draft.properties.map((p,i)=>{
              const update = (patch: Partial<Property>) => setDraft({...draft,
                properties:draft.properties.map(row=>row===p ? {...p,...patch} : row)})
              return <div key={p.id} className="inventory-form">
                <label>Propiedad {i+1}<input value={p.name} onChange={e=>update({name:e.target.value})}/></label>
                <label>Tipo<select value={typeof p.value} onChange={e=>update({value:e.target.value==='number'?0:e.target.value==='boolean'?false:''})}>
                  <option value="string">Texto</option><option value="number">Número</option><option value="boolean">Sí o no</option>
                </select></label>
                <label>Valor {typeof p.value==='boolean' ?
                  <input type="checkbox" checked={p.value} onChange={e=>update({value:e.target.checked})}/> :
                  typeof p.value==='number' ? <input type="number" step="any" defaultValue={p.value} onChange={e=>update({value:e.target.valueAsNumber})}/> :
                    <input value={p.value} onChange={e=>update({value:e.target.value})}/>}</label>
                <button type="button" onClick={()=>setDraft({...draft,properties:draft.properties.filter(row=>row!==p)})}>Quitar propiedad</button>
              </div>
            })}
            <button type="button" onClick={()=>setDraft({...draft,properties:[...draft.properties,{id:crypto.randomUUID(),name:'',value:''}]})}>Añadir propiedad</button>
          </>}
        {draft.kind === 'Individualizar' && <p>Se separa una unidad libre. Quedan {Math.max(0,(draft.old?.quantity ?? 1)-1)} en el lote.</p>}
        {draft.kind === 'Asignar' && <label>Posición<select value={draft.slot} onChange={e=>setDraft({...draft,slot:e.target.value})}>
          <option value="">Elige una posición</option>
          {slots.map(slot=><option key={slot} value={slot}>{position(slot)}</option>)}
        </select></label>}
        {!instance && (editing || 'amount' in move) && <label>{editing ? 'Cantidad total' : 'Unidades'}
          <input inputMode="numeric" value={draft.units} onChange={e => setDraft({...draft,units:e.target.value})}/>
        </label>}
        {draft.kind === 'Consumir' && <p>Retira una unidad. Aplica sus efectos manualmente.</p>}
        <div id="stock-result" role="status">{stale ? 'La base cambió. Cancela y abre de nuevo.' : result.error ??
          (result.item ? 'Resultado · ' + counts(result.item) : 'Se eliminará la fila completa.')}</div>
        <button type="button" onClick={cancel}>Cancelar</button>
        <button type="submit" disabled={!!stale || !!result.error}>{result.removal ? 'Revisar eliminación' : 'Confirmar'}</button>
      </form>
    </dialog>}
  </section>
}
