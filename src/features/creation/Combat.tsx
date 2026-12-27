import {keys} from './collections'
import {modifiers,protections} from '../../application/creation/editor'
import {Card,Field,type Editor} from './Fields'

const resources={health:'PV',mana:'PM'}
export function Combat(editor:Editor){
  const {draft:d,report:{stats},update}=editor
  const combat=d.combat
  const calculated=stats && Object.values(stats).every(Number.isFinite)?stats:undefined
  return <>
    <h2>Valores calculados</h2>
    {!calculated && <p>Completa los seis atributos y comprueba los modificadores para ver los cálculos.</p>}
    <div className="cw-stats">{Object.entries({'PV máximos':calculated?.maxHealth,'PM máximos':calculated?.maxMana,
      Iniciativa:calculated?.initiative,Esquiva:calculated?.dodge}).map(([label,n])=>
        <div key={label}><small>{label}</small><strong>{n??'—'}</strong></div>)}</div>
    <div className="cw-pair">{keys(resources).map(k=>{
      const current=d.resources[k].current
      const set=(v:string|null)=>update?.({...d,resources:{...d.resources,[k]:{current:v}}})
      return <div key={k}>
        {current==='maximum' && update?<><p>{resources[k]} actuales · Máximo</p>
          <button onClick={()=>set(null)}>Introducir manualmente</button></>:
          <Field editor={editor} title={resources[k]+' actuales'} path={'resources.'+k+'.current'} value={current}
            set={v=>set(v==='maximum'?'maximum ':v)}/>}
        {update && current!=='maximum' && <button disabled={!calculated} onClick={()=>{
          if(confirm('¿Usar siempre el máximo calculado de '+resources[k]+' y sustituir el valor actual?'))set('maximum')
        }}>Usar máximo de {resources[k]}</button>}
      </div>
    })}</div>
    <h2>Protecciones</h2>
    <div className="cw-pair">
      <Field editor={editor} title="Física" path="combat.physicalProtection" value={combat.physicalProtection}
        set={physicalProtection=>update?.({...d,combat:{...combat,physicalProtection}})}/>
      {keys(protections).map(k=><Field editor={editor} key={k} title={protections[k]} path={'combat.magicalProtection.'+k}
        value={combat.magicalProtection[k]} set={v=>update?.({...d,combat:{...combat,magicalProtection:{...combat.magicalProtection,[k]:v}}})}/>)}
    </div>
    <Card title="Modificadores avanzados" expanded={!update && !!d.ruleModifiers}>
      <div className="cw-pair">{keys(modifiers).map(k=><Field key={k} editor={editor} title={modifiers[k]} optional
        path={'ruleModifiers.'+k} value={d.ruleModifiers?.[k]} set={v=>{
          const ruleModifiers={...d.ruleModifiers}
          if(v==='')delete ruleModifiers[k]
          else ruleModifiers[k]=v
          update?.({...d,ruleModifiers})
        }}/>)}</div>
    </Card>
  </>
}
