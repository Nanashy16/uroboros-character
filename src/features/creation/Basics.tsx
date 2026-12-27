import {keys,replace} from './collections'
import { attributes, fillZeros, xp } from '../../application/creation/editor'
import { Card, Field, Remove, type Editor } from './Fields'
const identity={name:'Nombre',race:'Raza',ethics:'Ética',mentality:'Mentalidad',style:'Estilo'}
export function Basics(editor:Editor){
  const {draft:d,step,update}=editor
  if(step==='identity')return <>
    <div className="cw-pair">{keys(identity).map(k=><Field key={k} editor={editor} path={'identity.'+k}
      title={identity[k]} value={d.identity[k]} set={v=>update?.({...d,identity:{...d.identity,[k]:v}})}/>)}</div>
    <Card title="Biografía" expanded={!update && !!d.identity.biography}>
      <Field editor={editor} path="identity.biography" title="Historia" optional multiline value={d.identity.biography}
        set={v=>update?.({...d,identity:{...d.identity,biography:v}})}/>
    </Card>
    <h2>Rasgos raciales · {d.racialTraits.length}</h2>
    {d.racialTraits.map((item,i)=><Card key={item.id} title={item.name||'Nuevo rasgo'} expanded>
      {(['name','description'] as const).map(k=><Field key={k} editor={editor} path={'racialTraits['+i+'].'+k}
        title={k==='name'?'Nombre':'Descripción'} multiline={k==='description'} value={item[k]}
        set={v=>update?.({...d,racialTraits:replace(d.racialTraits,i,{...item,[k]:v})})}/>)}
      {update && <Remove name="rasgo" remove={()=>update({...d,racialTraits:d.racialTraits.filter(x=>x!==item)})}/>}
    </Card>)}
    {update && <button onClick={()=>update({...d,racialTraits:[...d.racialTraits,{id:crypto.randomUUID(),name:null,description:null}]})}>+ Añadir rasgo racial</button>}
  </>
  if(step==='attributes')return <>{keys(attributes).map(k=>{
    const a=d.attributes[k]
    const path='attributes.'+k
    const save=(part:Partial<typeof a>)=>update?.({...d,attributes:{...d.attributes,[k]:{...a,...part}}})
    return <Card key={k} title={attributes[k]+' · '+(a.value??'Pendiente')+' · '+a.skills.length+' habilidades'} expanded={!update || k==='strength'}>
      <Field editor={editor} path={path+'.value'} title={attributes[k]} value={a.value} set={value=>save({value})}/>
      {a.skills.map((skill,i)=><Card key={skill.id} title={skill.name||'Nueva habilidad'} expanded>
        <div className="cw-pair">{(['name','value'] as const).map(f=><Field key={f} editor={editor}
          title={f==='name'?'Habilidad':'Valor'} path={path+'.skills['+i+'].'+f} value={skill[f]}
          set={v=>save({skills:replace(a.skills,i,{...skill,[f]:v})})}/>)}</div>
        {update && <Remove name="habilidad" remove={()=>save({skills:a.skills.filter(x=>x!==skill)})}/>}
      </Card>)}
      {update && <button onClick={()=>save({skills:[...a.skills,{id:crypto.randomUUID(),name:null,value:null}]})}>+ Añadir habilidad</button>}
    </Card>
  })}</>
  return <>
    <div className="cw-pair">{keys(xp).map(k=><Field key={k} editor={editor} path={'progression.'+k}
      title={xp[k]} value={d.progression[k]} set={v=>update?.({...d,progression:{...d.progression,[k]:v}})}/>)}
      <Field editor={editor} title="Dinero" path="money" value={d.money} set={money=>update?.({...d,money})}/>
    </div>
    {update && <button onClick={()=>{if(confirm('¿Poner a cero solo los campos vacíos de experiencia y dinero?'))update(fillZeros(d))}}>
      Establecer campos vacíos a cero</button>}
  </>
}
