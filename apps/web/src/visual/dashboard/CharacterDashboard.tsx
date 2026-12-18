import { useId, useState } from 'react'
import { ChevronDown, Heart, Zap } from 'lucide-react'
import Portrait from '../../Portrait'
import type { CharacterState, SkillDefinition } from '../../../../../packages/engine/characters/types'
import css from './dashboard.module.css'

type Ability = Pick<SkillDefinition,'name'|'description'>

export interface DashboardProps extends Partial<Pick<CharacterState,'health'|'maxHealth'|'xp'|'dangerLevel'|'conditions'>> {
  name:string
  actions:number
  active?:boolean
  player?:string
  portrait?:string
  ranger?:boolean
  equipment?:readonly string[]
  backpack?:readonly string[]
  abilities?:readonly Ability[]
  roster?:readonly { id:string, name:string }[]
  selectedId?:string
  onSelect?:(id:string)=>void
}

const levels={ blue:'Azul',yellow:'Amarelo',orange:'Laranja',red:'Vermelho' }

export function CharacterPortrait({name,portrait,ranger}: Pick<DashboardProps,'name'|'portrait'|'ranger'>) {
  const [failed,setFailed]=useState<string>()
  return <div className={css.avatar}>
    {portrait && failed!==portrait
      ? <img alt={name} src={portrait} onError={()=>setFailed(portrait)}/>
      : <Portrait ranger={!!ranger}/>}
  </div>
}

export function HealthIndicator({health,maxHealth}:Pick<DashboardProps,'health'|'maxHealth'>){
  return <span title="Vida atual e máxima"><Heart aria-hidden size={15} color="#fa958c"/> Vida {health??'—'}{maxHealth!=null && '/'+maxHealth}</span>
}

export function ActionCounter({actions}:{actions:number}){
  return <span title="Ações disponíveis"><Zap aria-hidden size={15} color="#e6be79"/> Ações {actions}</span>
}

export function ExperienceTrack({xp,dangerLevel}:Pick<DashboardProps,'xp'|'dangerLevel'>){
  return <div className={css.xp}>Experiência {xp??'—'}
    {dangerLevel && <span className={css[dangerLevel]}>Perigo · {levels[dangerLevel]}</span>}
  </div>
}

export function AbilityPanel({abilities}:Pick<DashboardProps,'abilities'>){
  return <div><small>Habilidades</small>
    {abilities?.length ? abilities.map(({name,description},i)=>
      <details key={i}><summary title={description}>{name}</summary>{description}</details>)
      : abilities?'Nenhuma':'Sem dados'}
  </div>
}

export function EquipmentSlot({item}:{item:string}){
  return <span className={css.item} title={item}>{item}</span>
}

function Items({title,items}:{title:string,items?:readonly string[]}){
  return <div><small>{title}</small>
    {items?.length ? items.map((item,i)=><EquipmentSlot key={i} item={item}/>) : items?'Vazio':'Sem dados'}
  </div>
}

export function CharacterDashboard(props:DashboardProps){
  const [expanded,setExpanded]=useState(false)
  const panel=useId()
  const {name,player,actions,active,conditions,roster,onSelect,selectedId}=props
  return <div className={css.dashboard} role="region" aria-label={'Ficha de '+name}>
    {roster?.length && onSelect ?
      <select aria-label="Personagem" value={selectedId??''} onChange={e=>onSelect(e.target.value)}>
        <option value="" disabled>Selecionar personagem</option>
        {roster.map(({id,name})=><option key={id} value={id}>{name}</option>)}
      </select>:null}
    <button className={css.heading} type="button" aria-controls={panel} aria-expanded={expanded}
      onClick={()=>setExpanded(!expanded)} title={expanded?'Recolher ficha':'Ampliar ficha'}>
      <CharacterPortrait {...props}/>
      <span><strong>{name}</strong>{player && <span>{player}</span>}{active && <small>Turno ativo</small>}</span>
      <ChevronDown aria-hidden size={17}/>
    </button>
    <div className={css.stats} aria-live="polite"><HealthIndicator {...props}/><ActionCounter actions={actions}/></div>
    {!!conditions?.length && <div className={css.status}>{conditions.join(' · ')}</div>}
    <div id={panel} hidden={!expanded} className={css.panel}>
      <ExperienceTrack {...props}/>
      <Items title="Equipamento" items={props.equipment}/>
      <Items title="Mochila" items={props.backpack}/>
      <AbilityPanel abilities={props.abilities}/>
    </div>
  </div>
}
