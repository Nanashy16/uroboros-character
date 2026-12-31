import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { createSession } from '../application/session'
import type { Inventory, Inspection } from '../application/recovery/inspect'
import type { Refusal } from '../application/recovery/selection'
import { localRecovery, rescueGuard } from '../infrastructure/local/recovery'
import { createDownloads } from '../infrastructure/browser/files'
import { date, type Exchange, type Prepared } from './useExchange'

type Session = ReturnType<typeof createSession>
type Props = { session: Session, list: Exchange['list'], leave: (characters: boolean) => void }
type Intent = Awaited<ReturnType<ReturnType<Session['rescue']>['preview']>>
type Removal = Exclude<Awaited<ReturnType<ReturnType<Session['correction']>['prepare']>>, Refusal>
type Row = Inventory['available'][number] & { name: string, updated: string }
type Step =
  | { kind: 'reading' | 'sending' | 'refreshing' }
  | { kind: 'summary', view: Inventory, rows: Row[], offset: number, warning?: string }
  | { kind: 'preview', intent: Intent, row: Row }
  | { kind: 'ready', file: Prepared, row: Row, requested?: boolean }
  | { kind: 'confirm', intent: Removal }
  | { kind: 'error', text: string }
  | { kind: 'unknown', observed?: Inspection }
  | { kind: 'done', failed: boolean }

const selection = {
  none: 'No hay personaje seleccionado.',
  available: 'La selección apunta a una ficha disponible.',
  missing: 'No se encuentra la ficha seleccionada.',
  trash: 'La ficha seleccionada está en la papelera. Puedes restaurarla desde Personajes.',
  retired: 'La ficha seleccionada se eliminó definitivamente. Busca una copia externa.',
  invalid: 'No se puede leer la selección o la ficha seleccionada.',
  future: 'La ficha seleccionada necesita una versión posterior.',
  conflict: 'Hay datos contradictorios sobre la ficha seleccionada.',
}
const problems = {
  read: 'No hemos podido acceder a tus datos. Revisa los permisos del navegador.',
  missing: 'Aquí no hay datos anteriores visibles. Comprueba el perfil que usabas.',
  budget: 'Hay demasiados datos para completar la revisión. Conserva este perfil.',
  blocked: 'Guarda los cambios en las otras pestañas y ciérralas antes de reintentar.',
  timeout: 'La revisión tardó demasiado. Cierra las demás pestañas tras guardar.',
  legacy: 'Abre la aplicación normalmente para actualizar los datos anteriores.',
  newer: 'Necesitas una versión más reciente de la aplicación.',
  structure: 'No reconocemos la organización de estos datos. Conserva el perfil.',
}
const messages: Record<string,string> = {
  'ER08-008': 'Hay datos que no podemos leer. Conserva los originales.',
  'ER08-013': 'No se guardó el cambio. Libera espacio fuera de la aplicación.',
  'ER08-018': 'Resuelve los cambios pendientes o el borrador antes de continuar.',
  'ER08-019': 'Hay una versión más reciente. Revisa los datos de nuevo.',
  'ER08-020': 'La selección cambió en otra pestaña. Revisa los datos de nuevo.',
  'ER08-021': 'No podemos abrir el borrador. Consérvalo y vuelve atrás.',
  'ER08-022': 'Comprueba primero la creación pendiente en el asistente.',
  'ER08-029': 'No se pudo verificar la copia de esta ficha.',
  'ER08-035': 'La ficha o la selección ha cambiado. Revisa los datos de nuevo.',
  'ER08-036': 'No hay recursos suficientes para preparar esta copia.',
  'ER08-039': 'La vista ha caducado. Vuelve a preparar la descarga.',
  'ER08-040': 'Revisa la sesión, los cambios y el borrador antes de continuar.',
}
const guidance = 'Comprueba el perfil y el navegador que usabas. Si cambiaste de dispositivo, exporta allí la ficha y transfiere el archivo. Revisa Personajes y Papelera antes de importar para evitar duplicados. Sin la ficha ni otra copia no podemos recuperarla.'
const port = localRecovery()
const pageSize = 5

function consumer(session: Session) {
  // El diálogo reemplaza al editor y a los paneles de operaciones, nunca los cubre.
  const controller = new AbortController()
  const guard = rescueGuard(() => controller.signal.aborted)
  const rescue = session.rescue(port, guard)
  const correction = session.correction(port, guard)
  const downloads = createDownloads(rescue.prepare)
  return { rescue, correction, downloads, signal: controller.signal, guard,
    cancel() {
      controller.abort()
      rescue.cancel()
      correction.cancel()
      downloads.clear()
    },
  }
}

function focusStep(node: HTMLDialogElement) {
  node.scrollTop = 0
  const target = node.querySelector<HTMLElement>('[data-safe]') ?? node.querySelector('h2')
  target?.focus()
}

function Identity({row}: {row: Row}) {
  return <><strong><bdi>{row.name || 'Sin nombre'}</bdi></strong>
    <small>Revisión {row.revision} · {date(row.updated)}</small>
    <small>ID · <bdi>{row.id}</bdi></small></>
}

export default function RecoveryPanel({session, list, leave}: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const active = useRef<ReturnType<typeof consumer> | null>(null)
  const locked = useRef(false)
  const submitted = useRef(false)
  const receipt = useRef(false)
  const uncertain = useRef(false)
  const [step, show] = useState<Step>({kind:'reading'})
  const offset = useRef(0)
  const pointerReady = useRef(0)

  function clear() {
    active.current?.cancel()
    active.current = null
    locked.current = false
  }
  async function run(work: (view: ReturnType<typeof consumer>) => Promise<Step>, renew = false) {
    if (locked.current) return
    if (renew) clear()
    const view = active.current ??= consumer(session)
    locked.current = true
    show({kind: submitted.current ? 'sending' : receipt.current ? 'refreshing' : 'reading'})
    try {
      const result = await work(view)
      if (!view.signal.aborted) show(result)
    } catch (error) {
      if (!view.signal.aborted) {
        const code = (error as {code?: string})?.code ?? ''
        if (submitted.current) uncertain.current = true
        show(receipt.current ? {kind:'done',failed:true} : uncertain.current ? {kind:'unknown'} :
          {kind:'error', text:messages[code] ?? 'No se pudo completar la operación. Revisa la sesión e inténtalo de nuevo.'})
      }
    } finally {
      if (!view.signal.aborted) locked.current = submitted.current = false
    }
  }

  // Tras liberar la reserva de C, una respuesta perdida o una reanudación
  // puede dejar la selección anterior en memoria. Nunca descartar ni reenviar.
  async function reconcile() {
    if (session.hasChanges()) return false
    await session.recover()
    const {status} = session.snapshot()
    return status === 'empty' || status === 'saved'
  }

  function inspect(start = 0) {
    void run(async ({signal,guard}) => {
      const view = await port.inspect(signal)
      if (view.status !== 'complete') return uncertain.current ? {kind:'unknown',observed:view} :
        {kind:'error',text:problems[view.reason]}
      signal.throwIfAborted()
      const checked = uncertain.current
      if (checked && !await reconcile()) return {kind:'unknown',observed:view}
      signal.throwIfAborted()
      offset.current = start < view.available.length ? start : 0
      const rows: Row[] = []
      const draft = guard()
      let warning = draft === 'idle' && !session.hasChanges() ? undefined :
        messages[draft === 'uncertain' ? 'ER08-022' : draft === 'unknown' ? 'ER08-021' : 'ER08-018']
      // A solo entrega referencias. Completar una página con lecturas existentes,
      // sin abrir el listado global ni conservar registros en el estado de React.
      const state = session.snapshot()
      if (state.status === 'conflict' || (state.status === 'error' && state.character))
        warning = 'Vuelve a la ficha y resuelve el problema de la sesión antes de recuperar datos.'
      if (!warning && !checked) for (const ref of view.available.slice(offset.current, offset.current + pageSize)) {
        const cut = await port.captureAvailable(ref.id, signal).catch(error => {
          if (error?.code === 'ER08-008') return null
          throw error
        })
        if (!cut) {
          warning = messages['ER08-008']
          break
        }
        if (cut.record.revision !== ref.revision || cut.selection !== view.selection)
          return {kind:'error',text:messages['ER08-035']}
        rows.push({...ref,name:cut.record.character.identity.name,updated:cut.record.updatedAt})
      }
      if (checked) uncertain.current = false
      if (checked) warning = 'Estado consultado sin repetir el cambio. Vuelve a Personajes para comprobar la selección.'
      return {kind:'summary',view,rows,offset:offset.current,warning}
    }, true)
  }

  const start = useEffectEvent(() => inspect())
  useLayoutEffect(() => {
    const node = dialog.current!
    node.showModal()
    const suspend = () => {
      if (submitted.current || receipt.current) return
      clear()
      show(uncertain.current ? {kind:'unknown'} : {kind:'error',text:messages['ER08-039']})
    }
    const hide = () => { if (document.hidden) suspend() }
    document.addEventListener('visibilitychange',hide)
    window.addEventListener('pagehide',suspend)
    window.addEventListener('pageshow',suspend)
    let live = true
    queueMicrotask(() => { if (live) start() })
    return () => {
      live = false
      clear()
      node.close()
      document.removeEventListener('visibilitychange',hide)
      window.removeEventListener('pagehide',suspend)
      window.removeEventListener('pageshow',suspend)
    }
    // El consumidor se renueva en cada diagnóstico, no al publicar la sesión vacía.
  }, [])

  useLayoutEffect(() => {
    const node = dialog.current!
    pointerReady.current = performance.now() + 400
    focusStep(node)
  }, [step])

  function back() {
    if (submitted.current) return
    clear()
    if (['preview','ready','confirm'].includes(step.kind)) inspect(offset.current)
    else leave(receipt.current)
  }

  function confirm(intent: Removal) {
    if (locked.current) return
    submitted.current = true
    void run(async ({correction,signal}) => {
      const before = session.snapshot()
      const result = await correction.confirm(intent, async () => { await list() })
      signal.throwIfAborted()
      if (result.status === 'confirmed') {
        receipt.current = true
        // Incluso una sesión vacía puede conservar el ID huérfano hasta adoptEmpty.
        if (result.code && session.snapshot() === before) await reconcile()
        return {kind:'done',failed:!!result.code}
      }
      if (result.status === 'uncertain') {
        uncertain.current = true
        if (result.observed?.status === 'complete') await reconcile()
        return {kind:'unknown',observed:result.observed}
      }
      return {kind:'error',text:messages[result.code ?? ''] ?? (result.status === 'aborted'
        ? 'No se guardó el cambio. Revisa los datos antes de volver a confirmar.'
        : 'Los datos han cambiado o no se pueden verificar. Repite la revisión.')}
    })
  }

  const summary = step.kind === 'summary' ? step : undefined
  const counts = summary?.view.counts
  const observed = step.kind === 'unknown' && step.observed
  return <dialog ref={dialog} className="selector recovery" aria-labelledby="review-title"
    onCancel={e => {e.preventDefault();back()}}
    onClose={e => {
      // Un cierre nativo no cancelable no desmonta el panel de React.
      const node = e.currentTarget
      if (node.isConnected && !node.open) {
        node.showModal()
        focusStep(node)
      }
    }}
    onClickCapture={e => {
      if (e.detail > 1 || (e.detail && performance.now() < pointerReady.current && step.kind !== 'reading'))
        e.stopPropagation()
    }}
    onKeyDown={e => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (!e.repeat) back()
        return
      }
      if (e.repeat && ['Enter',' '].includes(e.key)) e.preventDefault()
      if (e.key !== 'Tab') return
      // Solo cerrar el ciclo en los extremos. Entre ellos, Tab sigue el orden nativo.
      const controls = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button, summary'))
        .filter(node => node.tabIndex >= 0 && !node.matches(':disabled') &&
          !node.closest('[inert]') && node.getClientRects().length && getComputedStyle(node).visibility === 'visible')
      const first = controls[0], last = controls.at(-1)
      if (!first || (e.shiftKey ? document.activeElement === first || document.activeElement?.id === 'review-title'
        : document.activeElement === last)) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target?.focus()
      }
    }}>
    <h2 tabIndex={-1} id="review-title">{step.kind === 'preview' ? 'Vista previa' :
      step.kind === 'confirm' ? '¿Quitar la selección?' : step.kind === 'ready' ? 'Copia preparada' : 'Datos locales'}</h2>
    {step.kind === 'reading' && <p role="status">Revisando este navegador…</p>}
    {step.kind === 'sending' && <p role="status">Comprobando y quitando la selección…</p>}
    {step.kind === 'refreshing' && <p role="status">Selección quitada. Actualizando lista…</p>}
    {summary && counts && <>
      <p role="status">Disponibles · {counts.available} · Papelera · {counts.trash}</p>
      <p>{selection[summary.view.selection]}</p>
      {!!(counts.invalid || counts.future || counts.conflict || summary.view.configurationErrors) &&
        <p className="warning" role="alert">Sin leer · {counts.invalid} · Versión posterior · {counts.future} · Conflictos · {counts.conflict} · Errores de configuración · {summary.view.configurationErrors}. Conservamos estos datos sin repararlos.</p>}
      <p>Se excluyen la papelera y las fichas eliminadas ({counts.retired}). Comprueba la última versión guardada.</p>
      {summary.warning ? <p className="warning" role="alert">{summary.warning}</p> : <>
        {summary.rows.map(row => <button key={row.id} className="review-row" data-preview onClick={() =>
          void run(async ({rescue}) => ({kind:'preview',row,intent:await rescue.preview(row)}))}>
          <Identity row={row}/><b>Ver ficha para recuperar</b></button>)}
        {summary.offset > 0 && <button onClick={() => inspect(summary.offset-pageSize)}>Anteriores</button>}
        {summary.offset+pageSize < counts.available && <button onClick={() => inspect(summary.offset+pageSize)}>Siguientes</button>}
        {['missing','trash','retired'].includes(summary.view.selection) && !counts.invalid && !counts.future &&
          !counts.conflict && !summary.view.configurationErrors && <button data-orphan onClick={() =>
            void run(async ({correction}) => {
              const intent = await correction.prepare()
              return 'status' in intent ? {kind:'error',text:messages[intent.code ?? ''] ?? 'No podemos verificar la selección. Repite la revisión.'}
                : {kind:'confirm',intent}
            })}>Quitar selección no válida</button>}
      </>}
      {counts.available ? <details><summary>¿Falta algún personaje?</summary><p>{guidance}</p></details> : <p>{guidance}</p>}
      <button onClick={() => inspect()}>Revisar de nuevo</button>
    </>}
    {step.kind === 'preview' && <>
      <Identity row={{...step.row,name:step.intent.name}}/>
      <p>Incluye la última versión guardada. No incluye la papelera ni otras fichas.</p>
      {!!step.intent.zeroQuantity && <p className="warning">Se conservan {step.intent.zeroQuantity} filas de inventario con cantidad y equipadas 0/0.</p>}
      <button data-safe onClick={back}>Cancelar</button>
      <button className="review-primary" data-save-copy onClick={() => void run(async ({downloads}) =>
        ({kind:'ready',row:{...step.row,name:step.intent.name},file:await downloads.replace(step.intent)}))}>Guardar una copia de esta ficha</button>
    </>}
    {step.kind === 'ready' && <>
      <Identity row={step.row}/>
      <p>Este archivo contiene datos de tu personaje. Guárdalo en un lugar privado.</p>
      {step.requested && <p className="outcome" role="status">Descarga solicitada. Comprueba el archivo en Descargas.</p>}
      <button data-rescue className="review-primary" onClick={e => {
        try {
          if (active.current?.guard() !== 'idle' || session.hasChanges()) throw Error()
          step.file.request(e.nativeEvent,step.requested)
          show({...step,requested:true})
        } catch { clear();show({kind:'error',text:'No podemos confirmar la descarga. Comprueba Descargas antes de preparar otra copia.'}) }
      }}>{step.requested ? 'Volver a descargar JSON' : 'Descargar JSON'}</button>
    </>}
    {step.kind === 'confirm' && <>
      <p>{selection[step.intent.reason]} ID · <bdi>{step.intent.id}</bdi></p>
      <p>No se borrará ningún personaje. Después podrás elegir otro.</p>
      <button data-safe onClick={back}>Cancelar</button>
      <button data-remove-selection onClick={() => confirm(step.intent)}>Confirmar y quitar selección</button>
    </>}
    {step.kind === 'unknown' && <>
      <p role="alert" className="warning">No sabemos si cambió la selección. Comprueba el estado sin repetir la operación.</p>
      {observed && <p>{observed.status === 'complete' ? selection[observed.selection] : problems[observed.reason]}</p>}
      <button onClick={() => inspect()}>Comprobar estado</button>
    </>}
    {step.kind === 'done' && <>
      <p role="status" className="outcome">Selección quitada</p>
      {step.failed && <><p role="alert">El cambio se guardó. Falta actualizar la lista.</p>
        <button data-update onClick={() => void run(async () => {
          if (session.snapshot().status !== 'empty' && !await reconcile()) return {kind:'done',failed:true}
          await list()
          return {kind:'done',failed:false}
        })}>Actualizar lista</button></>}
      <button onClick={back}>{step.failed ? 'Volver' : 'Ir a Personajes'}</button>
    </>}
    {step.kind === 'error' && <>
      <p role="alert" className="warning">{step.text}</p>
      <p>{guidance}</p>
      <button onClick={() => inspect()}>Reintentar revisión</button>
    </>}
    {['reading','summary','error','unknown','refreshing','ready'].includes(step.kind) &&
      <button data-review-back onClick={back}>{step.kind === 'reading' ? 'Cancelar' : 'Volver'}</button>}
  </dialog>
}
