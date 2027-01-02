import { managed, type DefenseMove } from '../features/character/defenses'
import WeaponReference from './WeaponReference'
import { visibleRows, position } from '../domain/uroboros/objects'
import { useLayoutEffect, useRef, useState } from 'react'
import type { Character } from '../domain/uroboros/character'
import type { InventoryItem, Property } from '../domain/uroboros/equipment'
import { prepareInventory, validCounts, type InventoryCommit, type Movement } from '../features/character/inventory'

const actions = ['Editar', 'Incrementar', 'Retirar', 'Equipar', 'Liberar', 'Consumir', 'Eliminar'] as const
const integer = (text: string) => /^\d+$/.test(text) ? Number(text) : NaN
type Draft = {
  base: Character, apply: InventoryCommit, origin: HTMLButtonElement, old?: InventoryItem,
  impact: string, damage: string
  properties: Property[], initialProperties: Property[]
  notes: string, initialNotes: string, slot: string, newId: string
  kind: Exclude<Movement,DefenseMove>['kind'], id: string, name: string, category: string, tier: string, units: string
}

function movement(d: Draft): Movement {
  const { kind, id, name, category, tier, units } = d
  switch (kind) {
    case 'Crear arma':
    case 'Editar arma':
    case 'Especializar':
      return { kind,id,category,notes:d.notes,properties:d.properties,
        data:{name,tier:tier.trim()?Number(tier):NaN,impact:d.impact.trim()?Number(d.impact):NaN,damage:d.damage} }
    case 'Individualizar':
      return { kind, id, newId:d.newId, notes:d.notes, properties:d.properties }
    case 'Empuñar':
    case 'Intercambiar':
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
  const hands = assignments?.filter(a=>a.slots.some(slot=>slot==='mainHand'||slot==='secondaryHand')) ?? []
  const occupied = new Map(assignments?.map(a => [a.itemId,a.slots.map(position).join(' + ')]))
  const details = new Map(character.inventory.map(i => [i.id,i]))
  const selected = draft && details.get(draft.id)
  const instance = selected && 'kind' in selected && selected.kind === 'instance' ? selected : undefined
  const slots = instance?.weapon ? ['mainHand','secondaryHand','mainHand+secondaryHand'] :
    instance?.defense ? [instance.origins[0]?.startsWith('armor:') ? instance.origins[0] : 'armor:0'] : ['accessory:0','accessory:1','container:0']
  const keys = new Map<string, number>()
  const categories = [...new Set(['Objetos Varios', 'Armas', 'Armaduras', ...inventory.map(i => i.category)])]
  function matches(i: InventoryItem) {
    const item=details.get(i.id)
    const term=query.trim().toLowerCase()
    return i.name.toLowerCase().includes(term) || (item && 'weapon' in item && item.weapon?.name.toLowerCase().includes(term))
  }
  const rows = inventory.map(i => {
    const n = keys.get(i.id) ?? 0
    keys.set(i.id, n + 1)
    return { row: i, key: i.id + ':' + n }
  }).filter(({ row: i }) => (!category || category === i.category) &&
    matches(i))
  const move = draft && movement(draft)
  const result = draft && move && prepareInventory(draft.base, move)
  const weaponForm = move && 'data' in move
  const editing = weaponForm || move?.kind === 'Editar' || move?.kind === 'Añadir'
  const stale = draft && (!ready || draft.base !== character)

  useLayoutEffect(() => {
    if (draft && !dialog.current?.open) {
      dialog.current?.showModal()
      dialog.current?.querySelector<HTMLElement>('input,textarea,select,button')?.focus()
    }
  }, [draft])

  function open(origin: HTMLButtonElement, kind: Exclude<Movement,DefenseMove>['kind'], old?: InventoryItem) {
    if (!ready) return announce('Espera a que el personaje esté guardado.')
    announce('')
    const detail = old && details.get(old.id)
    const notes = detail && 'notes' in detail ? detail.notes ?? '' : ''
    const properties = detail && 'properties' in detail ? detail.properties ?? [] : []
    const weapon = detail && 'weapon' in detail ? detail.weapon : undefined
    setDraft({ impact:String(weapon?.impact ?? 0),damage:weapon?.damage ?? '', properties, initialProperties:properties, notes, initialNotes:notes, slot:'', newId:crypto.randomUUID(), origin, kind, old, base: character, apply: editor(), id: old?.id ?? crypto.randomUUID(),
      name: weapon?.name ?? old?.name ?? '', category: old?.category ?? (kind==='Crear arma'?'Armas':category || 'Objetos Varios'),
      tier: String(weapon?.tier ?? old?.tier ?? (kind==='Crear arma'||kind==='Especializar'?0:'')), units: kind === 'Editar' ? String(old?.quantity) : '1' })
  }

  function cancel() {
    if (draft && !weaponForm && draft.kind!=='Empuñar' && (draft.properties !== draft.initialProperties || draft.notes !== draft.initialNotes || draft.slot || draft.name !== (draft.old?.name ?? '') ||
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
    const accepted = !!result.displaced?.length || !!result.removal && window.confirm('¿Eliminar la fila «' + draft.old?.name +
      '» y todas sus unidades (' + draft.old?.quantity + ')? Esta acción no se puede deshacer.')
    if (result.removal && !accepted) return close()
    const sent=draft.apply(move, accepted)
    if (sent && draft.kind==='Crear arma') { search(''); filter('') }
    announce(sent ? 'Cambio enviado al autoguardado. Consulta el estado de guardado.' :
      'La sesión cambió. Vuelve a revisar el objeto.')
    close()
  }

  return <section className="dashboard-section stock inventory-form">
    <h2>Inventario · {rows.length} de {inventory.length}</h2>
    <p>{assignments ? 'V2 · Los lotes tienen reservas manuales. Cada pieza individual ocupa sus propias posiciones.' :
      'Las unidades equipadas son reservas manuales. No modifican las armas ni la armadura registradas.'}</p>
    <WeaponReference attributes={character.attributes} mode="consulta"/>
    {assignments && <>
      <button className="add-item-button" onClick={e=>open(e.currentTarget,'Crear arma')}>Crear arma</button>
      <details><summary>Manos y munición · reglas manuales</summary>
        <p>Para varias unidades añade un lote, individualiza una y elige Especializar.
          Hasta un espacio admite una mano según condiciones. Dos espacios requieren ambas.
          Declara el agarre actual según la ficha y las excepciones del máster. No se guarda un requisito permanente.</p>
        <p>Incluye los bonos aplicables en el impacto. Gestiona manualmente los proyectiles consumidos al disparar,
          las jabalinas en juegos de diez recuperables y la devoción correspondiente a cada reliquia divina.</p>
      </details>
    </>}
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
      const available: Exclude<Movement,DefenseMove>['kind'][] = unit?.weapon ?
        ['Editar arma','Empuñar',...(row.equippedQuantity ? ['Liberar' as const] : []),
          ...(row.equippedQuantity && hands.length===2 ? ['Intercambiar' as const] : []),'Consumir','Eliminar'] :
        unit ? [...(!unit.defense && !row.equippedQuantity ? ['Especializar' as const] : []),'Editar',row.equippedQuantity?'Liberar':'Asignar','Consumir','Eliminar'] :
        assignments ? [...actions.slice(0,-1),'Individualizar','Eliminar'] : [...actions]
      return <article className="equipment-card" key={key}>
      <h3>{row.name} {row.tier !== undefined && '· T' + row.tier}</h3>
      <span>{row.category} {assignments && (unit ? '· Pieza individual' : '· Lote')}</span>
      {unit && <p>{unit.notes} {occupied.get(row.id)}
        {unit.weapon && ' · '+unit.weapon.name+' T'+unit.weapon.tier+' · Impacto '+unit.weapon.impact+' · Daño '+unit.weapon.damage+' · ID '+unit.id+(!row.equippedQuantity?' · Almacenada':'')}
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
        {instance?.weapon && !weaponForm && <p>{instance.weapon.name} T{instance.weapon.tier} · Impacto {instance.weapon.impact} · Daño {instance.weapon.damage} · {occupied.get(instance.id) ?? 'Almacenada'} · ID {instance.id}
          <br/>{instance.notes} {instance.properties?.map(p=><span key={p.id}> · {p.name} {String(p.value)}</span>)}</p>}
        {weaponForm && instance && <p>Fila de inventario · {instance.name} · T{instance.tier ?? 'sin indicar'}.
          El nombre y tier que ya coincidan seguirán al arma. Las diferencias se conservan.</p>}
        {(weaponForm || draft.kind==='Añadir') &&
          <WeaponReference attributes={character.attributes} mode={weaponForm?'arma':'lote'}
            copy={fields=>setDraft({...draft,...fields})}/>}
        {draft.kind==='Empuñar' && <WeaponReference attributes={character.attributes} mode="manos"
          grip={slot=>setDraft({...draft,slot})}/>}
        {editing && <>
          <label>Nombre<input type="text" value={draft.name} onChange={e => setDraft({...draft,name:e.target.value})}/></label>
          <label>Categoría<input list="stock-categories" value={draft.category} onChange={e => setDraft({...draft,category:e.target.value})}/></label>
          <datalist id="stock-categories">{categories.map(c => <option key={c} value={c}/>)}</datalist>
          <label>{weaponForm ? "Tier del arma" : "Tier opcional"}<input inputMode="numeric" value={draft.tier} onChange={e => setDraft({...draft,tier:e.target.value})}/></label>
        </>}
        {weaponForm && <>
          <label>Impacto manual<input value={draft.impact} onChange={e=>setDraft({...draft,impact:e.target.value})}/></label>
          <label>Daño textual<textarea value={draft.damage} onChange={e=>setDraft({...draft,damage:e.target.value})}/></label>
        </>}
        {(weaponForm || draft.kind === 'Individualizar' || (instance && editing)) &&
          <>
            <label>Notas individuales<textarea value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label>
            {draft.properties.map((p,i)=>{
              if (instance?.defense && managed(p)) return <p key={p.id}>{p.name} · {p.value} (editar en Protecciones)</p>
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
        {(draft.kind === 'Asignar' || draft.kind === 'Empuñar') && <label>Posición<select value={draft.slot} onChange={e=>setDraft({...draft,slot:e.target.value})}>
          <option value="">Elige una posición</option>
          {slots.map(slot=><option key={slot} value={slot}>{position(slot)}</option>)}
        </select></label>}
        {!weaponForm && !instance && (editing || 'amount' in move) && <label>{editing ? 'Cantidad total' : 'Unidades'}
          <input inputMode="numeric" value={draft.units} onChange={e => setDraft({...draft,units:e.target.value})}/>
        </label>}
        {draft.kind === 'Consumir' && <p>Retira una unidad. Aplica sus efectos manualmente.</p>}
        {draft.kind==='Intercambiar' && hands.map(a=>{
          const other=details.get(a.itemId)
          return <p key={a.itemId}>{position(a.slots[0])} recibirá el arma de la otra mano. Ahora · {other && 'weapon' in other && other.weapon?.name} · ID {a.itemId}</p>
        })}
        {!!result.displaced?.length && <div role="alert">
          <strong>Se desequiparán y quedarán almacenadas</strong>
          {result.displaced.map(id=>{
            const item=details.get(id)
            const weapon=item && 'weapon' in item ? item.weapon : undefined
            return <p key={id}>{occupied.get(id)} · {weapon?.name} T{weapon?.tier} · {weapon?.damage} · ID {id}</p>
          })}
        </div>}
        <div id="stock-result"  role="status">{stale ? 'La base cambió. Cancela y abre de nuevo.' : result.error ??
          (weaponForm ? (instance ? 'Se actualizará la pieza sin moverla.' : 'Se almacenará una unidad.') :
            draft.kind==='Empuñar' ? 'Destino · '+position(draft.slot)+' · Se liberan las demás posiciones del arma.' :
            draft.kind==='Intercambiar' ? 'Ambas armas cambiarán de mano.' : result.item ? 'Resultado · ' + counts(result.item) : 'Se eliminará la fila completa.')}</div>
        <button type="button" onClick={cancel}>Cancelar</button>
        <button type="submit" disabled={!!stale || !!result.error}>{result.displaced?.length ? 'Confirmar sustitución' : result.removal ? 'Revisar eliminación' : 'Confirmar'}</button>
      </form>
    </dialog>}
  </section>
}
