import type { CharacterRecord } from '../application/persistence/character-record'
import type { TrashCommand } from '../application/trash'

import { nameOf, identity } from '../application/selection'

export type Manage = (operation: TrashCommand['operation'], row: CharacterRecord) => void

export function Details({row, showId=true}: {row: CharacterRecord; showId?: boolean}) {
  const date = row.deletedAt ?? row.updatedAt
  return <div className="record-info">
    {showId && <small>ID · <bdi>{row.character.id}</bdi></small>}
    <span>{row.deletedAt ? 'Enviado' : 'Modificado'} el <time dateTime={date} title={date}
      aria-label={date}>{new Date(date).toLocaleString('es-ES')}</time> · <span className="revision">Revisión {row.revision}</span></span>
  </div>
}

type Props = { rows: CharacterRecord[]; disabled: boolean; manage: Manage }

export function TrashPanel({rows, disabled, manage}: Props) {
  return <>
    <p>Los personajes permanecerán aquí hasta que decidas eliminarlos definitivamente.
      Puedes restaurarlos en cualquier momento.</p>
    <p className="local-note">La papelera usa el almacenamiento local de este navegador. No es una copia de seguridad.</p>
    <div className="cards bin">
      {rows.map(row=><article key={row.character.id} data-id={row.character.id}>
        <strong>{nameOf(row)}</strong>
        <Details row={row}/>
        <div className="row-actions">
          <button data-restore disabled={disabled} aria-label={'Restaurar '+identity(row)}
            onClick={()=>manage('restore',row)}>Restaurar</button>
          <button className="danger" data-delete disabled={disabled}
            aria-label={'Eliminar definitivamente a '+identity(row)}
            onClick={()=>manage('delete',row)}>Eliminar definitivamente</button>
        </div>
      </article>)}
    </div>
  </>
}
