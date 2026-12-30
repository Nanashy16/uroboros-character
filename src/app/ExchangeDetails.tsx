import type { DocumentInfo, Preview } from './useExchange'

import { date } from './useExchange'

const original = {
  missing: 'El identificador original es desconocido en este navegador.',
  selected: 'El original es tu personaje seleccionado.',
  available: 'El original está disponible y no está seleccionado.',
  trash: 'La ficha existente permanecerá en la papelera.',
  retired: 'Identificador retirado. Se recuperará el contenido con un identificador nuevo.',
}

export function ExchangeDetails({info, preview}: {info: DocumentInfo; preview: Preview}) {
  const {source, view, revisionDifference: difference, index} = preview
  const {id, identity} = source.character
  const notices = preview.notices.filter(n => n.path.startsWith('records[' + index + '].'))
  const normalize = (name: string) => name.trim().normalize('NFC').toLowerCase()
  return <>
    <div className="file-grid">
      <section>
        <strong><bdi>{identity.name || 'Sin nombre'}</bdi></strong>
        <p>{identity.race} · {identity.style}</p>
        <p>ID original · <bdi>{id}</bdi></p>
        <p>Revisión original {source.revision}</p>
        <p>Creación · {date(source.createdAt)}</p>
        <p>Modificación · {date(source.updatedAt)}</p>
        <p>{info.kind === 'character' ? 'Individual' : 'Colección'} · Exportación {date(info.exportedAt)}</p>
      </section>
      <section id="file-notices">
        <b>{original[view.original]}</b>
        {difference !== null && <p>Revisión del archivo {difference < 0 ? 'anterior' :
          difference > 0 ? 'posterior' : 'igual'} a la local. La versión local no será sustituida.</p>}
        {view.matches.some(m => normalize(m.name) === normalize(identity.name)) &&
          <p>Ya existe un personaje con este nombre.</p>}
        {view.matches.map(m => <small key={m.id}>
          {m.deletedAt ? 'Papelera' : m.id === view.active?.character.id ? 'Seleccionado' : 'Disponible'} · <bdi>{m.name}</bdi>
          {' · ID '}<bdi>{m.id}</bdi> · Rev. {m.revision} · {date(m.updatedAt)}
        </small>)}
        {preview.emptyItems && <p>Se conservarán los objetos con cantidad y equipo a cero.</p>}
        {notices.some(n => n.code === 'MANUAL_ABILITY') && <p>Revisa las habilidades manuales.</p>}
        {notices.some(n => n.code === 'REVIEW_COUNTER') && <p>Revisa los contadores de progreso.</p>}
      </section>
    </div>
    <p id="file-effect">Se añadirá una ficha independiente. Tu selección actual no cambiará.
      Cada importación crea otra copia con el mismo nombre.</p>
  </>
}
