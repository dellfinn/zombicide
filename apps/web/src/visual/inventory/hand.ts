import names from '../../cardNames.json'
const catalog:Record<string,string[]> = names
export function handView(hand:readonly string[],ids:readonly string[]=[]){
  return hand.map((value,index)=>{
    const entry=Object.hasOwn(catalog,value)?catalog[value]:undefined
    const id=ids[index]||undefined
    return {key:id?'id:'+id:'slot:'+index+':'+value,id,index,value,name:entry?.[0]??value,english:entry?.[1]}
  })
}
export type CardRef=ReturnType<typeof handView>[number]
