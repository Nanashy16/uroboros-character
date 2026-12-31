import type { Character } from '../domain/uroboros/character'
import { fields, labels, prepareIdentity, startIdentity, type IdentityDraft } from '../features/character/identity'
import { SheetEditor, type Controls } from './SheetEditor'

export type EditorProps = {
  character: Character
  ready: boolean
  commit: (draft: IdentityDraft) => boolean
}

export function IdentityEditor(props: EditorProps) {
  return <SheetEditor {...props} title="Editar identidad" first="name"
    start={startIdentity} prepare={prepareIdentity} render={identityFields} />
}

function identityFields({ draft, setDraft, field, focus }: Controls<IdentityDraft>) {
  function changeTrait(index: number, key: 'name' | 'description', value: string) {
    const traits = draft.traits.map((row, i) => i === index ?
      { ...row, trait: { ...row.trait, [key]: value } } : row)
    setDraft({ ...draft, traits })
  }
  return <>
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
  </>
}
