export function keys<T extends object>(obj:T){return Object.keys(obj) as (keyof T & string)[]}
export function replace<T>(items:T[],index:number,item:T){
  return items.map((old,i)=>i===index?item:old)
}
