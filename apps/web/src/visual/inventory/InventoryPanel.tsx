import {useRef,useState} from 'react'
import {Bell,FlaskConical,Lamp, Shield, Sword, Layers} from 'lucide-react'
import {handView,type CardRef} from './hand'
import styles from './inventory.module.css'

type Action=(card:CardRef)=>void
export interface InventoryPanelProps {
  hand:readonly string[]
  remaining:number
  draw?:()=>void
  instanceIds?:readonly string[]
  equippedIds?:readonly string[]
  discardCount?:number
  capacity?:number
  images?:Readonly<Record<string,string>>
  descriptions?:Readonly<Record<string,string>>
  equip?:Action
  unequip?:Action
  discard?:Action
  trade?:Action
  reorder?:(card:CardRef,target:CardRef)=>void
}
function Face({card,images}:{card:CardRef,images:InventoryPanelProps['images']}){
  const src=images?.[card.value]
  const [broken,fail]=useState('')
  const icons=({Sino:Bell,Elixir:FlaskConical,Lanterna:Lamp,Broquel:Shield,Foice:Sword} as Record<string,typeof Bell>)
  const Icon=Object.hasOwn(icons,card.name)?icons[card.name]:Layers
  return <span className={styles.face}>
    {src&&broken!==src?<img alt={card.name} src={src} onError={()=>fail(src)}/>:<Icon size={24} aria-hidden/>}
    <span>{card.name}</span>
  </span>
}
export function InventoryPanel(p:InventoryPanelProps){
  const cards=handView(p.hand,p.instanceIds)
  const [key,select]=useState('')
  const [back,flip]=useState(false)
  const [confirm,ask]=useState<'discard'|'trade'|null>(null)
  const dialog=useRef<HTMLDialogElement>(null)
  const dragging=useRef<string|null>(null)
  const current=cards.find(c=>c.key===key)
  const full=p.capacity!==undefined && cards.length>=p.capacity
  const worn=(card:CardRef)=>!!card.id && p.equippedIds?.includes(card.id)
  const close=()=>dialog.current?.close()
  function run(action?:Action){
    if(current && action){close();action(current)}
  }
  function reorder(from?:CardRef,to?:CardRef){
    if(from && to && from!==to){close();p.reorder?.(from,to)}
  }
  return <div className={styles.panel}>
    <div className={styles.top}><small>Mão · {cards.length}</small>
      {p.discardCount!==undefined && <span>Descarte {p.discardCount}</span>}
      <button disabled={!p.draw||p.remaining<=0||full} onClick={()=>p.draw?.()}>
        {full?'Sem espaço':p.remaining<=0?'Pilha vazia':'Comprar ('+p.remaining+')'}
      </button>
    </div>
    <div className={styles.list}>
      {cards.map(card=><button key={card.key} draggable={!!p.reorder} title={'Inspecionar '+card.name}
        onDragStart={e=>{dragging.current=card.key;e.dataTransfer.setData('text/plain',card.key)}}
        onDragEnd={()=>{dragging.current=null}}
        onDragOver={e=>{if(p.reorder&&dragging.current)e.preventDefault()}}
        onDrop={e=>{e.preventDefault();reorder(cards.find(c=>c.key===dragging.current),card)}}
        onClick={()=>{select(card.key);flip(false);ask(null);dialog.current?.showModal()}}>
        <Face card={card} images={p.images}/>{worn(card)&&'Equipado'}
      </button>)}
    </div>
    <dialog className={styles.inspect} ref={dialog} aria-label="Inspecionar carta">
      <button onClick={close}>Fechar</button>
      {current?<><small>{current.id??'Posição '+(current.index+1)}</small>
        <button className={styles.flip} onClick={()=>flip(!back)} aria-label="Virar carta">
          {back?<Layers size={54}/>:<Face card={current} images={p.images}/>}
        </button>
        {!back&&<><p>{current.english}</p><p>{p.descriptions?.[current.value]}</p></>}
        {confirm?<><p>Confirmar {confirm==='trade'?'troca':'descarte'} de {current.name}?</p>
          <button onClick={()=>ask(null)}>Cancelar</button>
          <button disabled={!p[confirm]} onClick={()=>run(p[confirm])}>Confirmar</button>
        </>:<>
          {worn(current)?p.unequip&&<button onClick={()=>run(p.unequip)}>Desequipar</button>:p.equip&&<button onClick={()=>run(p.equip)}>Equipar</button>}
          {p.trade&&<button onClick={()=>ask('trade')}>Trocar</button>}
          {p.discard&&<button onClick={()=>ask('discard')}>Descartar</button>}
          {p.reorder&&[-1,1].map(step=><button key={step} disabled={!cards[current.index+step]} onClick={()=>reorder(current,cards[current.index+step])}>{step<0?'Anterior':'Próxima'}</button>)}
        </>}
      </>:<p>Carta fora da mão.</p>}
    </dialog>
  </div>
}
