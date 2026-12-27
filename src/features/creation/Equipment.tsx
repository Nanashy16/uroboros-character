import {keys,replace} from './collections'
import {Card,Field,Remove,type Editor} from './Fields'

const hands={mainHand:'Mano principal',secondaryHand:'Mano secundaria'}
const weapons={name:'Nombre',tier:'Tier',impact:'Impacto',damage:'Daño'}
const armor={name:'Nombre',tier:'Tier',durability:'Durabilidad'}
const inventory={name:'Nombre',category:'Categoría',tier:'Tier',quantity:'Cantidad total',equippedQuantity:'Cantidad equipada'}
export function Equipment(editor:Editor){
  const {draft:d,update}=editor
  const e=d.equipment
  const equip=(changes:Partial<typeof e>)=>update?.({...d,equipment:{...e,...changes}})
  return <>
    <h2>Armas</h2>
    {keys(hands).map(k=>{
      const item=e[k]
      if(!item)return update?<button key={k} onClick={()=>equip({[k]:{id:crypto.randomUUID(),name:null,tier:null,impact:null,damage:null}})}>
        + Arma · {hands[k]}</button>:<p key={k}>{hands[k]} · Libre</p>
      return <Card key={k} title={hands[k]+' · '+(item.name||'Nueva arma')} expanded>
        <div className="cw-pair">{keys(weapons).map(f=><Field key={f} editor={editor} path={'equipment.'+k+'.'+f}
          title={weapons[f]} value={item[f]} set={v=>equip({[k]:{...item,[f]:v}})}/>)}</div>
        {update && <Remove name="arma" remove={()=>{const equipment={...e};delete equipment[k];update({...d,equipment})}}/>}
      </Card>
    })}
    <h2>Armaduras · {e.armor.length}</h2>
    {e.armor.map((item,i)=><Card key={item.id} title={item.name||'Nueva armadura'} expanded>
      <div className="cw-pair">{keys(armor).map(f=><Field key={f} editor={editor} path={'equipment.armor['+i+'].'+f}
        title={armor[f]} value={item[f]} set={v=>equip({armor:replace(e.armor,i,{...item,[f]:v})})}/>)}</div>
      {update && <Remove name="armadura" remove={()=>equip({armor:e.armor.filter(x=>x!==item)})}/>}
    </Card>)}
    {update && <button onClick={()=>equip({armor:[...e.armor,{id:crypto.randomUUID(),name:null,tier:null,durability:null}]})}>+ Añadir armadura</button>}
    <h2>Inventario · {d.inventory.length}</h2>
    <small>Las cantidades se registran por separado del equipo.</small>
    {d.inventory.map((item,i)=><Card key={item.id} title={item.name||'Nuevo objeto'} expanded>
      <div className="cw-pair">{keys(inventory).map(f=><Field key={f} editor={editor} path={'inventory['+i+'].'+f}
        title={inventory[f]} optional={f==='tier'} options={f==='category'?['Armas','Armaduras','Objetos Varios']:undefined}
        value={item[f]} set={v=>{
          const next={...item,[f]:v}
          if(f==='tier'&&!v)delete next.tier
          update?.({...d,inventory:replace(d.inventory,i,next)})
        }}/>)}</div>
      {update && <Remove name="objeto" remove={()=>update({...d,inventory:d.inventory.filter(x=>x!==item)})}/>}
    </Card>)}
    {update && <button onClick={()=>update({...d,inventory:[...d.inventory,{id:crypto.randomUUID(),name:null,category:null,quantity:null,equippedQuantity:null}]})}>+ Añadir objeto</button>}
  </>
}
