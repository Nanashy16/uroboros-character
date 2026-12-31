import type { Character } from '../domain/uroboros/character'
import { keys, labels, prepareAttributes, startAttributes, type AttributeDraft } from '../features/character/attributes'
import { SheetEditor, type Controls } from './SheetEditor'

export type AttributeCommit = (draft: AttributeDraft, accepted: boolean) => boolean

export function AttributeEditor(props: { character: Character; ready: boolean; commit: AttributeCommit }) {
  return <SheetEditor {...props} title="Editar atributos y habilidades" first="strength"
    hint="No es una mejora con XP. Las retiradas se aplican al confirmar."
    start={startAttributes} prepare={prepareAttributes} render={attributeFields} />
}

function attributeFields({ draft, setDraft, field, focus }: Controls<AttributeDraft>) {
  return keys.map(key => {
    const { value, skills } = draft[key]
    const update = (rows: typeof skills) => setDraft({ ...draft, [key]: { value, skills: rows } })
    return <fieldset key={key}>
      <legend>{labels[key]}</legend>
      {field(key, labels[key], value, text => setDraft({ ...draft, [key]: { value: text, skills } }))}
      {skills.map((skill, i) => {
        const path = key + '-' + i
        const change = (prop: 'name' | 'value', text: string) =>
          update(skills.map(row => row === skill ? { ...row, [prop]: text } : row))
        return <div className="skill-edit" key={skill.original ?? 'new-' + skill.id}>
          {field(path + '-name', 'Habilidad ' + (i + 1), skill.name, text => change('name', text))}
          {field(path + '-value', 'Valor ' + (i + 1), skill.value, text => change('value', text))}
          <button aria-label={'Retirar habilidad ' + (i + 1) + ' ' + skill.name} onClick={() => {
            update(skills.filter(row => row !== skill))
            focus(key + '-add')
          }}>Retirar</button>
        </div>
      })}
      <button id={'edit-' + key + '-add'} onClick={() => {
        update([...skills, { original: null, id: crypto.randomUUID(), name: '', value: '' }])
        focus(key + '-' + skills.length + '-name')
      }}>Añadir habilidad de {labels[key]}</button>
    </fieldset>
  })
}
