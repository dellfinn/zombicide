import {useId, type ReactNode} from 'react'
import css from './hud.module.css'

export interface GameHUDProps {
  board?: ReactNode
  header?: ReactNode
  players?: ReactNode
  dashboard?: ReactNode
  actions?: ReactNode
  history?: ReactNode
}

export function GameHUD({board,header,players,dashboard,actions,history}:GameHUDProps){
  return <div className={css.shell}>
    {header && <div role="banner" className={css.top}>{header}</div>}
    <div className={css.body}>
      {players && <div role="region" aria-label="Participantes" className={css.players}>{players}</div>}
      <div className={css.center}>
        <div role="region" aria-label="Tabuleiro da partida" className={css.board}>{board}</div>
        {actions && <div className={css.actions} role="group" aria-label="Ações da partida">{actions}</div>}
        {history && <div className={css.log} role="log" aria-label="Histórico da partida" aria-relevant="additions text">{history}</div>}
      </div>
      {dashboard && <div className={css.dashboard} role="region" aria-label="Ficha e inventário">{dashboard}</div>}
    </div>
  </div>
}

export interface HUDActionProps {
  label:string
  hint?:string
  blocked?:string
  pressed?:boolean
  pending?:boolean
  icon?:ReactNode
  onClick:()=>void
}

export function HUDAction({label,hint,blocked,pressed,pending,icon,onClick}:HUDActionProps){
  const id=useId()
  const reason=pending?'Aguardando confirmação':blocked
  return <div className={css.action}>
    <button type="button" title={reason||hint} aria-pressed={pressed} aria-busy={pending}
      aria-disabled={!!reason} aria-describedby={reason||hint?id:undefined}
      onClick={()=>{if(!reason)onClick()}}>
      {icon}{label}{pending?'…':''}
    </button>
    {(reason||hint) && <span id={id} role="tooltip">{reason||hint}</span>}
  </div>
}
