import { useLayoutEffect, useRef, useState } from 'react'
import { modes, previewResource, type CommitResource, type Mode } from '../features/character/resources'

interface ResourceCardProps {
  ready: boolean
  commit: CommitResource
  title: string
  current: number
  maximum: number
  icon: string
  onChange: (update: (current: number) => number) => void
}

function ResourceCard({
  title, ready, commit,
  current,
  maximum,
  icon,
  onChange,
}: ResourceCardProps) {
  const percentage =
    maximum > 0
      ? Math.min(
          100,
          Math.max(0, (current / maximum) * 100),
        )
      : 0

  const dialog = useRef<HTMLDialogElement>(null)
  const origin = useRef<HTMLButtonElement>(null)
  const [draft, setDraft] = useState<{ mode: Mode, input: string, apply: CommitResource }>()
  const [notice, setNotice] = useState('')
  const preview = draft && previewResource(current, maximum, draft.mode, draft.input)
  const incompatible = !Number.isFinite(maximum) || current < 0 || current > maximum

  const editing = !!draft && ready
  useLayoutEffect(() => {
    if (editing) {
      dialog.current?.showModal()
      dialog.current?.querySelector('input')?.focus()
    }
  }, [editing])

  function close() {
    dialog.current?.close()
    setDraft(undefined)
    origin.current?.focus()
  }

  function cancel() {
    if (!draft?.input || window.confirm('¿Descartar la cantidad introducida?')) close()
  }

  function changeResource(amount: number) {
    setNotice('')
    onChange(value => previewResource(value, maximum, amount > 0 ? 'Recuperar' : 'Perder', '1').result ?? value)
  }

  return (
    <article className="resource-card">
      <div className="resource-card-header">
        <span
          className="resource-icon"
          aria-hidden="true"
        >
          {icon}
        </span>

        <h3>{title}</h3>
      </div>

      <p className="resource-value" aria-live="polite" aria-atomic="true">
        <b className="resource-sr">{title} </b>
        <strong>{current}</strong>
        <span> / {maximum}</span>
      </p>

      <div
        className="resource-bar"
        role={incompatible ? undefined : 'progressbar'}
        aria-valuemin={0}
        aria-valuemax={maximum}
        aria-valuenow={current}
        aria-label={`${title}: ${current} de ${maximum}`}
      >
        <div
          className="resource-bar-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>

      <div
        className="resource-controls"
        aria-label={`Modificar ${title}`}
      >
        <button type="button" disabled={incompatible} aria-label={`Restar 1 a ${title}`}
          onClick={() => changeResource(-1)}>-1</button>
        <button type="button" disabled={incompatible} aria-label={`Sumar 1 a ${title}`}
          onClick={() => changeResource(1)}>+1</button>
        <button type="button" ref={origin} aria-label={`Ajustar ${title}`}
          aria-disabled={!ready || incompatible}
          onClick={() => {
            if (!ready || incompatible) return
            setNotice('')
            setDraft({ mode: 'Perder', input: '', apply: commit })
          }}>Ajustar</button>
      </div>
      <div role="status">{incompatible ? 'Valor incompatible. Revisa la ficha.' : notice}</div>
      {draft && ready && <dialog ref={dialog} className="resource-dialog" aria-label={`Ajustar ${title}`}
        onCancel={event => { event.preventDefault(); cancel() }}>
        <form onSubmit={event => {
          event.preventDefault()
          if (!draft || !preview?.delta || !dialog.current?.open) return
          if (!ready || !draft.apply(draft.mode, draft.input))
            setNotice('La ficha cambió. Vuelve a revisar el ajuste.')
          close()
        }}>
          <h2>{title} · {current} / {maximum}</h2>
          <label>Operación
            <select value={draft?.mode ?? modes[0]} onChange={event => {
              if (draft) setDraft({ ...draft, mode: event.target.value as Mode })
            }}>{modes.map(mode => <option key={mode}>{mode}</option>)}</select>
          </label>
          <label>Cantidad
            <input inputMode="decimal" autoComplete="off" value={draft?.input ?? ''}
              aria-describedby={'review-' + title} aria-invalid={!!preview?.error}
              onChange={event => { if (draft) setDraft({ ...draft, input: event.target.value }) }} />
          </label>
          <div role="status" id={'review-' + title}>
            {preview?.error ?? (preview && <>
              {draft?.mode} {draft?.input} · Resultado {preview.result} / {maximum} ·
              Variación {preview.delta! > 0 ? '+' : ''}{preview.delta}
              {preview.delta === 0 && ' · Sin cambios'}
            </>)}
          </div>
          <button type="submit" disabled={!preview?.delta || !ready}>Confirmar</button>
          <button type="button" onClick={cancel}>Cancelar</button>
        </form>
      </dialog>}
    </article>
  )
}

export default ResourceCard
