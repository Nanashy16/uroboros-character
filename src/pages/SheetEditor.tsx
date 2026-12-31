import { useEffect, useRef, useState } from 'react'
import type { Character } from '../domain/uroboros/character'
import './identity.css'

export type Controls<T> = {
  character: Character
  draft: T
  setDraft: (value: T) => void
  focus: (id: string) => void
  field: (id: string, label: string, value: string, change: (text: string) => void, multiline?: boolean) => React.ReactNode
}
type Props<T> = {
  character: Character
  ready: boolean
  title: string
  first: string
  hint?: string
  operation?: string
  start: (base: Character) => T
  prepare: (base: Character, draft: T) => {
    errors: Record<string, string>
    warnings: string[]
    differences: string[]
    adjustments?: string[]
    canReview?: boolean
  }
  render: React.ComponentType<Controls<T>>
  commit: (draft: T, accepted: boolean) => boolean
}

export function SheetEditor<T>(props: Props<T>) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [opening, setOpening] = useState<Props<T>>()
  return <>
    <button ref={trigger} className="identity-open" disabled={!props.ready} onClick={() => setOpening(props)}>
      {props.title}
    </button>
    {opening && <Editor {...opening} stale={!props.ready || opening.character !== props.character}
      close={() => { setOpening(undefined); trigger.current?.focus() }} />}
  </>
}

function Editor<T>({ character, commit, stale, close, title, first, hint, operation, start, prepare, render: Fields }: Props<T> & { stale: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(() => start(character))
  const [review, setReview] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [rejected, setRejected] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const { errors, differences, warnings, adjustments = [], canReview = true } = prepare(character, draft)
  const dirty = canReview && (differences.length > 0 || Object.keys(errors).length > 0)
  const invalid = Object.keys(errors)
  const blocked = stale || rejected
  const focus = (id: string) => requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>('#edit-' + id)?.focus())

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    node.querySelector<HTMLInputElement>('#edit-' + first)?.focus()
    return () => node.close()
  }, [first])
  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function finish() {
    dialog.current?.close()
    close()
  }
  function cancel() {
    if (!dirty || window.confirm('¿Descartar los cambios? Cancela para seguir editando.')) finish()
  }
  function field(id: string, label: string, value: string, change: (text: string) => void, multiline = false) {
    const error = attempted && errors[id]
    const attrs = {
      id: 'edit-' + id, value, 'aria-invalid': !!error,
      'aria-describedby': error ? 'error-' + id : undefined,
      'aria-required': id !== 'biography',
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => change(event.target.value),
    }
    return <div key={id}>
      <label htmlFor={attrs.id}>{label}</label>
      {multiline ? <textarea {...attrs} rows={id === 'biography' ? 5 : 3} /> : <input {...attrs} />}
      {error && <span className="identity-error" id={'error-' + id}>{error}</span>}
    </div>
  }
  return <dialog ref={dialog} className="identity-editor" aria-labelledby="edit-title"
    onCancel={event => { event.preventDefault(); cancel() }}>
    <h2 id="edit-title" tabIndex={-1}>{review ? 'Revisar cambios' : title}</h2>
    <p>{operation ?? 'Corrección manual'} · {hint} El borrador se pierde al cerrar la pestaña. Solo se guardará al confirmar.</p>
    {blocked && <p role="alert">La ficha ha cambiado o la sesión está bloqueada. No se aplicó el borrador. Cierra el editor y revisa la ficha.</p>}
    {!review && attempted && invalid.length > 0 && <div className="identity-error">
      <strong>Revisa estos campos</strong>
      {invalid.map(id => <button key={id} onClick={() => focus(id)}>{errors[id]}</button>)}
    </div>}
    {!review && <>
      <Fields character={character} draft={draft} setDraft={setDraft} field={field} focus={focus} />
    </>}
    {review && <ul>{differences.map((text, i) => <li key={i}>{text}</li>)}</ul>}
    <div role="status">{warnings.map(text => <p key={text} className="identity-warning">{text}</p>)}</div>
    {review && adjustments.length > 0 && <fieldset>
      <legend>Los recursos superan el nuevo máximo</legend>
      <ul>{adjustments.map(text => <li key={text}>{text}</li>)}</ul>
      <label className="resource-consent">
        <input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} />
        Acepto reducir los recursos indicados al confirmar.
      </label>
    </fieldset>}
    <div className="identity-actions">
      <button onClick={cancel}>Cancelar</button>
      {review && <button onClick={() => { setAccepted(false); setReview(false); focus(first) }}>Seguir editando</button>}
      {review ? <button className="primary" disabled={blocked || (!!adjustments.length && !accepted)} onClick={() => {
        if (commit(draft, accepted)) finish()
        else { setRejected(true); focus('title') }
      }}>Confirmar cambios</button> :
        <button className="primary" disabled={blocked || !dirty} onClick={() => {
          setAttempted(true)
          if (invalid.length) return focus(invalid[0])
          setReview(true)
          focus('title')
        }}>Revisar cambios</button>}
    </div>
  </dialog>
}
