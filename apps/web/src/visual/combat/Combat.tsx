import {useEffect,useRef,useState} from 'react'
import {validateAttack,type AttackCommand,type CombatState} from '../../../../../packages/engine/combat'
import {describe,type Cue} from './events'
import css from './combat.module.css'

export interface CombatPanelProps {
  state:CombatState
  playerId:string
  attackerId:string
  onAttack:(cmd:AttackCommand)=>void
  pending?:boolean
}

export function CombatPanel({state,playerId,attackerId,onAttack,pending}:CombatPanelProps){
  const [weapon,setWeapon]=useState('')
  const [target,setTarget]=useState('')
  const weapons=state.attackers[attackerId]?.equippedWeaponIds.map(id=>state.weapons[id]).filter(Boolean)??[]
  const current=weapons.find(w=>w.id===weapon)??weapons[0]
  if(!current)return <p>Sem arma equipada.</p>
  const command=(targetEnemyId:string)=>({targetEnemyId,playerId,attackerId,weaponId:current.id})
  const enemies=Object.values(state.enemies)
  const validTarget=enemies.some(e=>e.id===target)
  const preview=validTarget?validateAttack(state,command(target)):null
  return <fieldset disabled={pending} className={css.panel}>
    <legend>Ataque</legend>
    <label>Arma <select value={current.id} onChange={e=>setWeapon(e.target.value)}>
      {weapons.map(w=><option key={w.id} value={w.id}>{w.name}</option>)}
    </select></label>
    <div>Alcance {current.minRange}–{current.maxRange} · Dados {current.dice} · Dano {current.damage}</div>
    {!enemies.length&&<span>Nenhum alvo na mesa.</span>}
    {enemies.map(e=>{
      const result=validateAttack(state,command(e.id))
      return <button key={e.id} type="button" disabled={!result.ok} aria-pressed={target===e.id} onClick={()=>setTarget(e.id)}>
        {e.id} · {e.zoneId} · {result.ok?'Distância '+result.distance:result.reason}
      </button>
    })}
    <button type="button" disabled={!preview?.ok} onClick={()=>preview?.ok&&onAttack(command(target))}>
      {pending?'Aguardando confirmação…':preview?.ok?'Atacar '+target+' · Custo '+preview.actionCost:'Selecione um alvo válido'}
    </button>
  </fieldset>
}

export function CombatEffects({queue,onDone,reducedMotion=false}:{queue:readonly Cue[],onDone:(id:string)=>void,reducedMotion?:boolean}){
  const head=queue[0]
  const id=head?.id
  const done=useRef(onDone)
  useEffect(()=>{done.current=onDone},[onDone])
  useEffect(()=>{
    if(id===undefined)return
    const timer=setTimeout(()=>done.current(id),reducedMotion?350:1200)
    return ()=>clearTimeout(timer)
  },[id,reducedMotion])
  return <div role="status" aria-live="polite">
    {head&&<div key={head.id} className={css.cue} data-motion={!reducedMotion} data-effect={head.event.type==='ATTACK_RESOLVED'&&!head.event.armorBlocked&&head.event.roll.hits?head.effect:'notice'}>
      {describe(head.event)}
    </div>}
  </div>
}
