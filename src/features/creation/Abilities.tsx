import {keys,replace} from './collections'
import {useState} from 'react'
import {createManualAbility,fromCatalog} from '../../application/creation/draft'
import {talentsCatalog} from '../../domain/uroboros/catalog/talents'
import {masteryCatalog} from '../../domain/uroboros/catalog/masteries'
import {miraclesCatalog,psalmsCatalog} from '../../domain/uroboros/catalog/miracles'
import type {CharacterAbility} from '../../domain/uroboros/abilities'
import {Card,Field,Remove,type Editor} from './Fields'

const labels={name:'Nombre',description:'Descripción',requirements:'Requisitos',actionType:'Tipo de acción',source:'Fuente'}
const groups=[
  ['talents','Talentos',talentsCatalog],
  ['miracles','Salmos completos',psalmsCatalog],
  ['miracles','Milagros individuales',miraclesCatalog],
  ['masteries','Maestrías',masteryCatalog.map(m=>({...m,description:m.reward,requirements:m.unlockObjective}))],
] as const

function Picker({title,items,ids,add}:{title:string;items:readonly CharacterAbility[];ids:Set<string>;add:(a:CharacterAbility)=>void}){
  const [query,search]=useState('')
  const found=items.filter(x=>x.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <Card title={'Buscar en catálogo · '+title}>
    <label>Buscar por nombre<input type="search" value={query} onChange={e=>search(e.target.value)}/></label>
    {!found.length && <p>Sin coincidencias.</p>}
    {found.map(x=><Card key={x.id} title={x.name}>
      {x.description && <p>{x.description}</p>}
      {x.requirements && <p>Requisitos · {x.requirements}</p>}
      {x.actionType && <p>Acción · {x.actionType}</p>}
      <button disabled={ids.has(x.id)} onClick={()=>add(fromCatalog(x))}>{ids.has(x.id)?'Ya añadido':'Añadir '+x.name}</button>
    </Card>)}
  </Card>
}

export function Abilities(editor:Editor){
  const {draft:d,update}=editor
  return <>{groups.map(([key,title,items])=>{
    const psalms=items===psalmsCatalog
    const list=d[key]
    const ids=new Set(list.map(x=>x.id==='devocion-deidad'?'devocion-a-deidad':x.id??''))
    const add=(a:CharacterAbility)=>update?.({...d,[key]:[...list,a]})
    const selected=list.map((item,i)=>({item,i})).filter(({item})=>key!=='miracles' ||
      psalmsCatalog.some(p=>p.id===item.id)===psalms)
    return <section key={title}>
      <h2>{title} · {selected.length}</h2>
      {psalms && <small>Para aprender solo un milagro, usa el apartado de milagros individuales.</small>}
      {selected.map(({item,i})=>{
        const known=items.some(x=>x.id===item.id || (item.id==='devocion-deidad' && x.id==='devocion-a-deidad'))
        return <Card key={item.id} title={(item.name||'Nueva capacidad')+(known?' · Catálogo':' · Personalizada')} expanded={!known || !update}>
          {keys(labels).filter(f=>!known || item[f]).map(f=><Field key={f} editor={known?{...editor,update:undefined}:editor}
            title={labels[f]} optional={f!=='name'} multiline={f==='description'} value={item[f]} path={key+'['+i+'].'+f}
            set={v=>update?.({...d,[key]:replace(list,i,{...item,[f]:v})})}/>)}
          {update && <Remove name="capacidad" remove={()=>update({...d,[key]:list.filter(x=>x!==item)})}/>}
        </Card>
      })}
      {update && <Picker title={title} items={items} ids={ids} add={add}/>}
      {update && !psalms && <button onClick={()=>add(createManualAbility({name:''}))}>+ Crear capacidad personalizada</button>}
    </section>
  })}</>
}
