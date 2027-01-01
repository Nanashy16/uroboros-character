import { useLayoutEffect, useRef, useState } from 'react'
import type { Character } from '../domain/uroboros/character'
import type { InventoryItem } from '../domain/uroboros/equipment'
import { prepareInventory, validCounts, type InventoryCommit, type Movement } from '../features/character/inventory'

const actions = ['Editar', 'Incrementar', 'Retirar', 'Equipar', 'Liberar', 'Consumir', 'Eliminar'] as const
const integer = (text: string) => /^\d+$/.test(text) ? Number(text) : NaN
type Draft = {
  base: Character, apply: InventoryCommit, origin: HTMLButtonElement, old?: InventoryItem,
  kind: Movement['kind'], id: string, name: string, category: string, tier: string, units: string
}

function movement(d: Draft): Movement {
  const { kind, id, name, category, tier, units } = d
  switch (kind) {
    case 'Añadir':
    case 'Editar':
      return { kind, id, name, category, quantity: integer(units),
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
  const { inventory } = character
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
      dialog.current?.querySelector<HTMLElement>('input,button')?.focus()
    }
  }, [draft])

  function open(origin: HTMLButtonElement, kind: Movement['kind'], old?: InventoryItem) {
    if (!ready) return announce('Espera a que el personaje esté guardado.')
    announce('')
    setDraft({ origin, kind, old, base: character, apply: editor(), id: old?.id ?? crypto.randomUUID(),
      name: old?.name ?? '', category: old?.category ?? (category || 'Objetos Varios'),
      tier: old?.tier?.toString() ?? '', units: kind === 'Editar' ? String(old?.quantity) : '1' })
  }

  function cancel() {
    if (draft && (draft.name !== (draft.old?.name ?? '') ||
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
    const neighbor = (card?.nextElementSibling?.matches('article') ? card.nextElementSibling :
      card?.previousElementSibling)?.querySelector('button')
    requestAnimationFrame(() => {
      const target = origin?.isConnected ? origin : neighbor?.isConnected ? neighbor : add.current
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
    <p>Las unidades equipadas son reservas manuales. No modifican las armas ni la armadura registradas.</p>
    <label>Buscar por nombre<input type="search" value={query} onChange={e => search(e.target.value)}/></label>
    <label>Filtrar por categoría<select value={category} onChange={e => filter(e.target.value)}>
      <option value="">Todas</option>
      {categories.filter(Boolean).map(c => <option key={c}>{c}</option>)}
    </select></label>
    <button ref={add} className="add-item-button" onClick={e => open(e.currentTarget,'Añadir')}>Añadir objeto</button>
    <div role="status">{notice}</div>
    {!rows.length && <p>{inventory.length ? 'Sin coincidencias. Revisa los filtros.' : 'Añade tu primer objeto personalizado.'}</p>}
    {rows.map(({row,key},index) => <article className="equipment-card" key={key}>
      <h3>{row.name} {row.tier !== undefined && '· T' + row.tier}</h3>
      <span>{row.category}</span>
      <p>{counts(row)}</p>
      <div className="inventory-action-group">
        {actions.map(kind => <button key={kind} aria-label={kind + ' ' + row.name + ' · fila ' + (index + 1)}
          onClick={e => open(e.currentTarget, kind, row)}>{kind}</button>)}
      </div>
    </article>)}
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
        {(editing || 'amount' in move) && <label>{editing ? 'Cantidad total' : 'Unidades'}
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
