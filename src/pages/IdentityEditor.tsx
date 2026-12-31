import { useEffect, useRef, useState } from 'react'
import type { Character } from '../domain/uroboros/character'
import { fields, labels, prepareIdentity, startIdentity, type IdentityDraft } from '../features/character/identity'
import './identity.css'

export type EditorProps = {
  character: Character
  ready: boolean
  commit: (draft: IdentityDraft) => boolean
}

export function IdentityEditor(props: EditorProps) {
  const trigger = useRef<HTMLButtonElement>(null)
  const [opening, setOpening] = useState<EditorProps>()
  return <>
    <button ref={trigger} className="identity-open" disabled={!props.ready} onClick={() => setOpening(props)}>
      Editar identidad
    </button>
    {opening && <Editor {...opening} stale={!props.ready || opening.character !== props.character}
      close={() => { setOpening(undefined); trigger.current?.focus() }} />}
  </>
}

function Editor({ character, commit, stale, close }: EditorProps & { stale: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [draft, setDraft] = useState(() => startIdentity(character))
  const [review, setReview] = useState(false)
  const [attempted, setAttempted] = useState(false)
  const [rejected, setRejected] = useState(false)
  const { errors, differences, warnings } = prepareIdentity(character, draft)
  const dirty = differences.length > 0
  const invalid = Object.keys(errors)
  const blocked = stale || rejected
  const focus = (id: string) => requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>('#edit-' + id)?.focus())

  useEffect(() => {
    const node = dialog.current!
    node.showModal()
    return () => node.close()
  }, [])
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
    if (!dirty || window.confirm('¿Descartar los cambios de identidad? Cancela para seguir editando.')) finish()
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
  function changeTrait(index: number, key: 'name' | 'description', value: string) {
    const traits = draft.traits.map((row, i) => i === index ?
      { ...row, trait: { ...row.trait, [key]: value } } : row)
    setDraft({ ...draft, traits })
  }
  return <dialog ref={dialog} className="identity-editor" aria-labelledby="edit-title"
    onCancel={event => { event.preventDefault(); cancel() }}>
    <h2 id="edit-title" tabIndex={-1}>{review ? 'Revisar cambios' : 'Editar identidad'}</h2>
    <p>Corrección manual · El borrador se pierde al cerrar la pestaña. Solo se guardará al confirmar.</p>
    {blocked && <p role="alert">La ficha ha cambiado o la sesión está bloqueada. No se aplicó el borrador. Cierra el editor y revisa la ficha.</p>}
    {!review && attempted && invalid.length > 0 && <div className="identity-error">
      <strong>Revisa estos campos</strong>
      {invalid.map(id => <button key={id} onClick={() => focus(id)}>{errors[id]}</button>)}
    </div>}
    {!review && <>
      <div className="identity-grid">
        {fields.map(key => field(key, labels[key], draft.identity[key] ?? '', value =>
          setDraft({ ...draft, identity: { ...draft.identity, [key]: value } }), key === 'biography'))}
      </div>
      <h3>Rasgos raciales</h3>
      {draft.traits.map(({ original, trait }, i) => <fieldset key={original === null ? 'new-' + trait.id : original}>
        <legend>Rasgo {i + 1}</legend>
        {field('trait-' + i + '-name', 'Nombre del rasgo', trait.name, value => changeTrait(i, 'name', value))}
        {field('trait-' + i + '-description', 'Descripción', trait.description, value => changeTrait(i, 'description', value), true)}
        <button aria-label={'Retirar rasgo ' + (i + 1) + ' ' + trait.name} onClick={() => {
          setDraft({ ...draft, traits: draft.traits.filter((_, n) => n !== i) })
          focus('add')
        }}>Retirar rasgo</button>
      </fieldset>)}
      <button id="edit-add" onClick={() => {
        const trait = { id: crypto.randomUUID(), name: '', description: '' }
        setDraft({ ...draft, traits: [...draft.traits, { original: null, trait }] })
        focus('trait-' + draft.traits.length + '-name')
      }}>Añadir rasgo</button>
    </>}
    {review && <ul>{differences.map((text, i) => <li key={i}>{text}</li>)}</ul>}
    {warnings.map(text => <p key={text} className="identity-warning">{text}</p>)}
    <div className="identity-actions">
      <button onClick={cancel}>Cancelar</button>
      {review && <button onClick={() => { setReview(false); focus('name') }}>Seguir editando</button>}
      {review ? <button className="primary" disabled={blocked} onClick={() => {
        if (commit(draft)) finish()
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
