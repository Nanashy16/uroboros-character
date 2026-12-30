import { useLayoutEffect, useRef, useState } from 'react'
import { ExportError } from '../application/exchange/export'
import { ImportError, type ExportIntent } from '../application/exchange/port'
import { ExchangeError } from '../application/exchange/format'
import { ordered, nameOf } from '../application/selection'
import type { CharacterRecord } from '../application/persistence/character-record'
import { readBytes } from '../infrastructure/browser/files'
import type { DocumentInfo, Exchange, Observation, Prepared, Preview } from './useExchange'
import { date } from './useExchange'
import { ExchangeDetails } from './ExchangeDetails'

type Props = {
  review: (saved?: string) => void
  returnReview: boolean
  exchange: Exchange
  active?: string
  sheet: boolean
  choose: (id: string) => Promise<boolean>
  leave: (where: 'list' | 'back' | 'opened', id?: string) => void
}

type Step =
  | {kind: 'home' | 'single' | 'all'}
  | {kind: 'waiting'; label: string}
  | {kind: 'ready'; copy: Prepared; repeat?: boolean}
  | {kind: 'choices'; info: DocumentInfo}
  | {kind: 'preview'; info: DocumentInfo; preview: Preview}
  | {kind: 'sending'}
  | {kind: 'unknown'; id: string; observed?: Observation; checking?: boolean}
  | {kind: 'saved'; id: string; list: 'loading' | 'failed' | 'done' | 'opening'}

const observations: Record<string, string> = {
  missing: 'No se encontró el registro.',
  matching: 'Hay una ficha idéntica a la prevista. No podemos saber quién la añadió.',
  different: 'Hay otra ficha con ese identificador.',
  trash: 'La ficha está en la papelera.',
  retired: 'El identificador está retirado.',
  unreadable: 'No se pudo leer. Repite solo la comprobación.',
}

function explain(error: unknown) {
  if (error instanceof ExchangeError && error.code === 'ER07-11') {
    // Solo rutas conocidas. Una clave arbitraria del JSON puede contener datos privados.
    const path = /^(records\[\d+\](?:\.character)?(?:\.(?:identity|inventory|equipment|progression))?|records|formatVersion|exportedAt|appVersion|format|kind|app)\b/.exec(error.path)
    return 'Faltan datos o hay campos incompatibles en ' + (path?.[0] ?? 'el documento') + '. Solicita otra copia.'
  }
  if (error instanceof ImportError && error.code === 'ER07-21')
    return 'Sesión ocupada. Revisa los cambios pendientes y el borrador antes de continuar.'
  if (error instanceof ImportError && error.code === 'ER07-22')
    return 'Han cambiado las coincidencias. Vuelve a elegir el archivo para revisar la vista previa.'
  if (error instanceof ImportError || error instanceof ExchangeError || error instanceof ExportError)
    return error.message + '. ' + error.action + '.'
  return 'No se pudo consultar el almacenamiento. Comprueba el espacio y vuelve a intentarlo.'
}

const reference = (row: CharacterRecord) => ({id: row.character.id, revision: row.revision})

export default function ExchangePanel({review, returnReview, exchange, active: origin, sheet, choose, leave}: Props) {
  const restore = useRef(returnReview)
  const [active] = useState(origin)
  const {importer, downloads} = exchange
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const ticket = useRef(0)
  const locked = useRef(false)
  const [versionList, reload] = useState(0)
  const pointerReady = useRef(0)
  const [rows, setRows] = useState<CharacterRecord[]>([])
  const [step, show] = useState<Step>({kind:'waiting', label:'Consultando personajes…'})
  const [message, report] = useState('')
  const [notice, announce] = useState('')
  const [target, select] = useState(active)
  const row = rows.find(r => r.character.id === target)
  const protectedStep = step.kind === 'sending' || step.kind === 'unknown' || step.kind === 'saved'

  useLayoutEffect(() => {
    const node = dialog.current!
    const epoch = ticket
    node.showModal()
    const file = input.current!
    function cancelled() {
      announce('Selección cancelada. Puedes volver a elegir el mismo archivo.')
      node.querySelector<HTMLButtonElement>('[data-import]')?.focus()
    }
    file.addEventListener('cancel', cancelled)
    return () => {
      ++epoch.current
      importer.cancel()
      downloads.clear()
      file.removeEventListener('cancel', cancelled)
      node.close()
    }
  }, [downloads, importer])

  useLayoutEffect(() => {
    const version = ++ticket.current
    exchange.list().then(list => {
      if (version !== ticket.current) return
      setRows(ordered(list, active))
      show({kind:!restore.current && sheet && active && !versionList ? 'single' : 'home'})
    }).catch(error => {
      if (version !== ticket.current) return
      report(explain(error))
      show({kind:'home'})
    })
  }, [exchange, active, sheet, versionList])

  useLayoutEffect(() => {
    const node = dialog.current!
    // Un segundo toque puede caer sobre un control recién montado.
    pointerReady.current = performance.now() + 400
    node.scrollTop = 0
    if (restore.current && step.kind === 'home') {
      restore.current = false
      node.querySelector<HTMLButtonElement>('[data-review]')?.focus()
    } else node.querySelector('h2')?.focus()
  }, [step.kind])

  useLayoutEffect(() => {
    if (protectedStep) return
    const invalidate = () => {
      if (locked.current) return
      ++ticket.current
      downloads.clear()
      importer.cancel()
      show({kind:'waiting', label:'Actualizando personajes…'})
      reload(n => n + 1)
      announce('Sesión reanudada o suspendida. Vuelve a preparar el archivo.')
    }
    const hide = () => { if (document.hidden) invalidate() }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', invalidate)
    window.addEventListener('pageshow', invalidate)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', invalidate)
      window.removeEventListener('pageshow', invalidate)
    }
  }, [downloads, importer, protectedStep])

  const canLeaveSaved = step.kind === 'saved' && (step.list === 'done' || step.list === 'failed')

  function back() {
    if (step.kind === 'sending') {
      // cancel devuelve false en cuanto C entrega la escritura al puerto.
      if (importer.cancel()) announce('Operación cancelada antes del envío.')
      return
    }
    if (locked.current || (step.kind === 'saved' && !canLeaveSaved) || step.kind === 'unknown') return
    ++ticket.current
    importer.cancel()
    downloads.clear()
    if (step.kind === 'saved') leave('list', step.id)
    else leave('back')
  }

  async function prepare(label: string, work: () => Promise<Step>) {
    if (locked.current) return
    const version = ++ticket.current
    report('')
    announce('')
    show({kind:'waiting', label})
    try {
      const result = await work()
      if (version === ticket.current) show(result)
    } catch (error) {
      if (version !== ticket.current) return
      importer.cancel()
      show({kind:'home'})
      report(explain(error))
    }
  }

  function exportFile(intent: ExportIntent) {
    void prepare('Guardando cambios y verificando la copia…', async () =>
      ({kind:'ready', copy:await downloads.replace(intent)}))
  }

  async function refresh(id: string) {
    const version = ++ticket.current
    locked.current = true
    show({kind:'saved', id, list:'loading'})
    try {
      const list = await exchange.list()
      if (version !== ticket.current) return
      setRows(ordered(list, active))
      show({kind:'saved', id, list:'done'})
    } catch {
      if (version === ticket.current) show({kind:'saved', id, list:'failed'})
    } finally { locked.current = false }
  }

  async function confirm(preview: Preview) {
    if (locked.current) return
    locked.current = true
    const version = ++ticket.current
    show({kind:'sending'})
    try {
      const result = await importer.confirm(preview.token)
      if (version !== ticket.current) return
      if (result.status === 'confirmed') return await refresh(result.id)
      if (result.status === 'uncertain') show({kind:'unknown', id:result.id})
      else leave('back')
    } catch (error) {
      if (version !== ticket.current) return
      announce('')
      report(explain(error))
      show({kind:'home'})
    } finally {
      importer.cancel()
      locked.current = false
    }
  }

  async function check(id: string) {
    if (locked.current) return
    locked.current = true
    show({kind:'unknown', id, checking:true})
    try { show({kind:'unknown', id, observed:await importer.check()}) }
    finally { locked.current = false }
  }

  async function openCopy(id: string) {
    if (locked.current) return
    locked.current = true
    show({kind:'saved', id, list:'opening'})
    try {
      if (await choose(id)) return leave('opened')
    } catch { /* El alta ya se confirmó. */ }
    finally { locked.current = false }
    report('La copia se creó, pero no se pudo abrir. Vuelve a Personajes.')
    show({kind:'saved', id, list:'done'})
  }

  const title = step.kind === 'preview' ? 'Vista previa' : step.kind === 'ready' ? 'Copia preparada' :
    step.kind === 'saved' ? 'Copia importada' : step.kind === 'choices' ? 'Elige un personaje' :
    step.kind === 'single' ? 'Exportar personaje' : step.kind === 'all' ? 'Copiar todos los disponibles' :
    'Archivos de personajes'
  return <dialog className="selector exchange" ref={dialog} aria-labelledby="file-title"
    onPointerDownCapture={e => {
      if (e.target instanceof Element && e.target.closest('[data-copy],[data-download]') &&
        performance.now() < pointerReady.current) e.preventDefault()
    }}
    onClickCapture={e => {
      if (e.detail > 1) e.stopPropagation()
      if (e.detail && e.target instanceof Element && e.target.closest('[data-copy],[data-download]')) {
        if (performance.now() < pointerReady.current) e.stopPropagation()
        else pointerReady.current = performance.now() + 400
      }
    }}
    onCancel={e => { if (e.target === e.currentTarget) { e.preventDefault(); back() } }}
    onKeyDown={e => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (!e.repeat) back()
        return
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.repeat) e.preventDefault()
      if (e.key !== 'Tab') return
      const buttons = e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled')
      const first = buttons[0], last = buttons[buttons.length-1]
      if (!first || (e.shiftKey ? document.activeElement === first || document.activeElement?.id === 'file-title'
        : document.activeElement === last)) {
        e.preventDefault()
        const destination = e.shiftKey ? last : first
        destination?.focus()
      }
    }}>
    <h2 id="file-title" tabIndex={-1}>{title}</h2>
    <input hidden ref={input} type="file" accept=".json,application/json" aria-label="Elegir archivo JSON"
      onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        void prepare('Comprobando archivo…', async () => {
          const info = await importer.open(() => readBytes(file))
          return info.kind === 'collection' ? {kind:'choices', info} :
            {kind:'preview', info, preview:await importer.preview(0)}
        })
      }}/>
    {message && <p role="alert">{message}</p>}
    {notice && <p role="status">{notice}</p>}
    {step.kind === 'home' && <>
      {message && <button onClick={() => { report(''); reload(n => n + 1) }}>Actualizar vista</button>}
      <p>Elige un archivo JSON del dispositivo para añadir una copia.</p>
      <button data-import onClick={() => {
        report('')
        announce('')
        const file = input.current
        if (!file || file.type !== 'file' || typeof File === 'undefined' || !File.prototype.arrayBuffer)
          return report('No puedes elegir archivos aquí. Usa un navegador compatible.')
        try { file.click() } catch { report('No puedes elegir archivos aquí. Usa un navegador compatible.') }
      }}>Importar personaje</button>
      {!rows.length ? <p>No hay personajes disponibles para exportar.</p> :
        <div className="file-grid">
          <button data-single onClick={() => { report(''); announce(''); show({kind:'single'}) }}>Exportar personaje</button>
          <button data-all onClick={() => { report(''); announce(''); show({kind:'all'}) }}>Copiar todos los disponibles ({rows.length})</button>
        </div>}
      <button data-review onClick={() => review()}>Revisar datos locales</button>
      <button data-back onClick={back}>{sheet ? 'Volver a la ficha' : 'Volver a Personajes'}</button>
    </>}
    {step.kind === 'waiting' && <p role="status">{step.label}</p>}
    {step.kind === 'single' && <div className="file-grid">
      <div className="file-list">{rows.map(item =>
        <button key={item.character.id} aria-pressed={item === row} onClick={() => select(item.character.id)}>
          <bdi>{nameOf(item)}</bdi>{item.character.id === active && ' · Activo'}
          <small>ID · <bdi>{item.character.id}</bdi> · {date(item.updatedAt)}</small>
        </button>)}</div>
      <section>{row ? <>
        <strong><bdi>{nameOf(row)}</bdi></strong>
        <p>ID · <bdi>{row.character.id}</bdi></p>
        <p>Modificación · {date(row.updatedAt)}</p>
        <button data-prepare onClick={() => exportFile({kind:'character', ...reference(row)})}>Preparar archivo</button>
      </> : <p>Elige una ficha de la lista.</p>}</section>
    </div>}
    {step.kind === 'all' && <>
      <p>Se incluirán todos los personajes disponibles ({rows.length}). Quedan fuera la papelera, los borradores y la configuración de instalación. No es una restauración integral.</p>
      <button data-prepare onClick={() => exportFile({kind:'collection', expected:rows.map(reference)})}>Preparar colección</button>
    </>}
    {['all','single','ready'].includes(step.kind) && <p>El archivo puede contener información privada. Guárdalo en un lugar seguro.</p>}
    {step.kind === 'ready' && <>
      <p>{step.copy.kind === 'collection' ? 'Colección' : 'Personaje'} · {step.copy.references.length} en total · {date(step.copy.exportedAt)}</p>
      <div className="file-list">{step.copy.references.map(ref =>
        <small key={ref.id}><bdi>{rows.find(r => r.character.id === ref.id)?.character.identity.name}</bdi> · ID <bdi>{ref.id}</bdi> · Rev. {ref.revision}</small>)}</div>
      <button data-download onClick={event => {
        if (event.detail > 1) return
        try {
          step.copy.request(event.nativeEvent, step.repeat)
          show({...step, repeat:true})
          report('')
          announce('Descarga solicitada. Comprueba el archivo en Descargas o Archivos.')
        } catch (error) {
          if (error instanceof ExportError && error.code === 'ER07-20') show({...step, repeat:true})
          report(explain(error))
        }
      }}>{step.repeat ? 'Volver a descargar JSON' : 'Descargar JSON'}</button>
    </>}
    {step.kind === 'choices' && <>
      <p>Colección · {step.info.choices.length} personajes. Solo se importará el que confirmes.</p>
      <button data-file-cancel onClick={back}>Cancelar</button>
      <div className="file-list">{step.info.choices.map((item,index) =>
        <button data-choice key={item.id} onClick={() => void prepare('Buscando coincidencias…', async () =>
          ({kind:'preview', info:step.info, preview:await importer.preview(index)}))}>
          <bdi>{item.name || 'Sin nombre'}</bdi><small>ID · <bdi>{item.id}</bdi> · Rev. {item.revision} · {date(item.updatedAt)}</small>
        </button>)}</div>
    </>}
    {step.kind === 'preview' && <ExchangeDetails info={step.info} preview={step.preview}/>}
    {!protectedStep && step.kind !== 'home' && step.kind !== 'choices' && <button data-file-cancel onClick={back}>Cancelar</button>}
    {step.kind === 'preview' && <button data-copy aria-describedby="file-effect file-notices"
      onClick={e => { if (e.detail < 2) void confirm(step.preview) }}>Importar como copia</button>}
    {step.kind === 'sending' && <p role="status">Importando… Si cierras la página, revisa las fichas antes de repetir.</p>}
    {step.kind === 'unknown' && <>
      <p role="alert">No sabemos si se añadió la copia. Revisa las fichas y la papelera antes de repetir. ID · <bdi>{step.id}</bdi></p>
      <p role="status">{step.checking ? 'Comprobando…' : step.observed && observations[step.observed.observation]}
        {step.observed?.selectionChanged && ' La selección ha cambiado.'}</p>
      <button data-check disabled={step.checking} onClick={() => void check(step.id)}>Comprobar resultado</button>
      {step.observed && <button onClick={() => {
        if (importer.acknowledgeUncertainty()) leave('list')
      }}>Finalizar la comprobación y revisar Personajes</button>}
    </>}
    {step.kind === 'saved' && <>
      <p className="outcome"><bdi>{rows.find(item => item.character.id === step.id)?.character.identity.name}</bdi> ID de la copia · <bdi>{step.id}</bdi></p>
      {step.list === 'failed' ? <>
        <p role="alert">Copia creada. Lista sin actualizar. No vuelvas a importarla.</p>
        <button data-review onClick={() => review(step.id)}>Revisar datos locales</button>
        <button data-refresh onClick={() => void refresh(step.id)}>Actualizar lista</button>
      </> : step.list === 'done' ?
        <button data-open-copy onClick={() => void openCopy(step.id)}>Abrir copia</button>
        : <p role="status">{step.list === 'loading' ? 'Actualizando lista…' : 'Abriendo copia…'}</p>}
      {canLeaveSaved && <button data-return onClick={back}>Volver a Personajes</button>}
    </>}
  </dialog>
}
