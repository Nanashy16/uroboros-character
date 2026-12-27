import { sections } from './sections'
import { steps, type Attempt, type Step } from '../../application/creation/temporary'

const labels = {
  unseen:'Sin visitar', visited:'Visitado', pending:'Pendiente', complete:'Completo',
  warning:'Con avisos', error:'Con errores',
}
type Status = keyof typeof labels
export function Navigation({ a, go, checks = {} }: {
  a: Attempt; go: (step:Step) => void; checks?: Partial<Record<Step, Status>>
}) {
  const number = steps.indexOf(a.step)+1
  const status = (step:Step) => checks[step] ?? (a.pending.includes(step) ? 'pending' :
    a.visited.includes(step) ? 'visited' : 'unseen')
  return <nav aria-label="Apartados de creación">
    <strong>Paso {number} de 7</strong>
    <progress aria-label="Posición en el asistente" value={number} max={7} />
    <select aria-label="Ir a un apartado visitado" value={a.step} onChange={e=>{
      const step = steps.find(s=>s===e.target.value)
      if (step) go(step)
    }}>
      {steps.map((s,i)=><option key={s} value={s} disabled={!a.visited.includes(s)}>
        {i+1}. {sections[s][0]} · {labels[status(s)]}
      </option>)}
    </select>
    <ol>{steps.map((s,i)=><li key={s}>
      <button disabled={!a.visited.includes(s)} aria-current={a.step===s?'step':undefined} onClick={()=>go(s)}>
        <span>{i+1}</span><div>{sections[s][0]}
          <small data-state={status(s)}>{a.step===s?'Actual · ':''}{labels[status(s)]}</small>
        </div>
      </button>
    </li>)}</ol>
  </nav>
}
