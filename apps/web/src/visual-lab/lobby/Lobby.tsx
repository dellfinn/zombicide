import {useState,type ReactNode} from 'react'
import {Castle,Copy,Link,Plus} from 'lucide-react'
import {inviteUrl,newRoom,roomCode} from './room'
import s from './lobby.module.css'

interface LobbyProps {
  onJoin:(code:string)=>void
  initialRoom?:string
  onBack?:()=>void
  onResume?:()=>void
  settings?:ReactNode
  pending?:boolean
  error?:string|null
}

export function Lobby({onJoin,initialRoom='',onBack,onResume,settings,pending=false,error}:LobbyProps){
  const [code,setCode]=useState(initialRoom)
  const [invalid,setInvalid]=useState(false)
  return <div className={s.stage}>
    <div className={s.box}>
      <Castle size={42} color="#e6be79" aria-hidden/>
      <small>Mesa cooperativa</small>
      <h2>Vigília de Cinzas</h2>
      <p>Crie uma sala e compartilhe o convite com seu grupo.</p>
      <button className={s.primary} disabled={pending} onClick={()=>onJoin(newRoom())}><Plus size={18}/>Criar sala</button>
      <form onSubmit={event=>{
        event.preventDefault()
        if(pending)return
        const normalized=roomCode(code)
        setInvalid(!normalized)
        if(normalized)onJoin(normalized)
      }}>
        <label>Código da sala
          <input autoCapitalize="none" spellCheck={false} disabled={pending} value={code} onChange={e=>{setInvalid(false);setCode(e.target.value)}} aria-invalid={invalid} placeholder="Ex. torre-7"/>
        </label>
        {invalid && <p role="alert">Use de 3 a 32 letras sem acentos, números ou hífens.</p>}
        <button type="submit" disabled={pending}>Entrar na sala</button>
      </form>
      {pending&&<p role="status">Conectando…</p>}
      {error&&<p role="alert">{error}</p>}
      {onResume&&<button onClick={onResume}>Continuar partida</button>}
      {settings}
      {onBack&&<button onClick={onBack}>Voltar</button>}
    </div>
  </div>
}

export function RoomInvite({room}:{room:string}){
  const [feedback,setFeedback]=useState<{code:string;message:string;manual?:string}>()
  const code=roomCode(room)
  if(!code)return <span role="alert">Código inválido</span>
  async function copy(value:string,code:string){
    try{
      await navigator.clipboard.writeText(value)
      setFeedback({code,message:'Copiado!'})
    }catch{
      setFeedback({code,message:'Selecione e copie manualmente.',manual:value})
    }
  }
  return <div className={s.invite}>
    <strong>{code}</strong>
    <button aria-label="Copiar código" title="Copiar código" onClick={()=>copy(code,code)}><Copy size={16}/></button>
    <button aria-label="Copiar link" title="Copiar link" onClick={()=>copy(inviteUrl(location.href,code),code)}><Link size={16}/></button>
    {feedback?.code===code&&<><span role="status">{feedback.message}</span>
      {feedback.manual&&<input aria-label="Copiar manualmente" readOnly value={feedback.manual} onFocus={e=>e.currentTarget.select()}/>}</>}
  </div>
}

export function ConnectionNotice({status,onRetry,onBack}:{status:'loading'|'full'|'missing'|'disconnected',onRetry?:()=>void,onBack?:()=>void}){
  return <div className={s.box}>
    <p role="status">{{loading:'Conectando…',full:'Sala cheia',missing:'Sala inexistente',disconnected:'Conexão interrompida'}[status]}</p>
    {onRetry&&status!=='loading'&&<button onClick={onRetry}>Reconectar</button>}
    {onBack&&<button onClick={onBack}>Voltar</button>}
  </div>
}

type Choice={value:string,options:readonly {id:string,name:string,disabled?:boolean}[],onChange:(id:string)=>void}
interface WaitingProps{
  room:string
  players:readonly {id:string,name:string,host?:boolean,ready:boolean}[]
  mission?:Choice
  character?:Choice
  onReady?:()=>void
  onStart?:()=>void
  canStart?:boolean
  onLeave:()=>void
}
export function WaitingRoom({room,players,mission,character,onReady,onStart,canStart,onLeave}:WaitingProps){
  return <div className={s.box}>
    <RoomInvite room={room}/>
    <ul>{players.map(p=><li key={p.id}>{p.name}{p.host?' · Anfitrião':''} · {p.ready?'Pronto':'Aguardando'}</li>)}</ul>
    {[mission,character].map((choice,i)=>choice&&<label key={i}>{i?'Personagem':'Missão'}
      <select value={choice.value} onChange={e=>choice.onChange(e.target.value)}>
        {choice.options.map(o=><option key={o.id} value={o.id} disabled={o.disabled}>{o.name}</option>)}
      </select>
    </label>)}
    {onReady&&<button onClick={onReady}>Alternar prontidão</button>}
    {onStart&&<button disabled={!canStart} onClick={onStart}>Iniciar partida</button>}
    <button onClick={onLeave}>Sair da sala</button>
  </div>
}

export function MatchResult({won,stats,onBack}:{won:boolean,stats:ReactNode,onBack:()=>void}){
  return <div className={s.box}><h2>{won?'Vitória':'Derrota'}</h2>{stats}<button onClick={onBack}>Voltar ao lobby</button></div>
}
