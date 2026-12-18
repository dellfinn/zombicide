import { io } from 'socket.io-client'
import type { snapshot, EngineCommand, EngineDomainEvent } from '../../../../packages/engine/engine'

export type RoomState = ReturnType<typeof snapshot>
type Intent = {type:'draw'|'end'} | {type:'move';to:string} | {type:'open_door';doorId:string}
export interface View {
  id?:string
  state?:RoomState
  error:string|null
  pending:boolean
  events:EngineDomainEvent[]
}
export const initial:View={pending:false,error:null,events:[]}

export function connectRoom(room:string, update:(view:View)=>void, url?:string) {
  const socket=io(url,{autoConnect:false})
  let view=initial
  let pendingId:string|undefined
  let seq=0
  let timer:ReturnType<typeof setTimeout>|undefined
  function publish(next:View){view=next;update(view)}
  function clear(){clearTimeout(timer);pendingId=undefined}
  function reset(error:string|null){
    clear()
    publish({...initial,error})
  }
  function watch(){
    timer=setTimeout(()=>{
      clear()
      publish({...view,pending:false,error:'Sem confirmação da sala. Verifique a conexão.'})
    },10000)
  }
  socket.on('connect',()=>{
    reset(null)
    watch()
    socket.emit('join',{room})
  })
  socket.on('disconnect',()=>reset('Conexão interrompida.'))
  socket.on('connect_error',()=>reset('Servidor indisponível.'))
  socket.on('denied',(error:string)=>{
    clear()
    publish({...view,pending:false,error})
  })
  socket.on('state',(state:RoomState)=>{
    const prev=view.state
    if(prev&&state.revision<=prev.revision)return
    if(!pendingId||state.processedCommandIds.includes(pendingId))clear()
    const added=prev?state.events.filter(e=>e.revision>prev.revision):[]
    publish({id:socket.id,state,pending:!!pendingId,error:null,events:[...view.events,...added]})
  })
  socket.connect()
  return {
    send(intent:Intent,revision?:number){
      const {state,id,pending}=view
      if(!socket.connected||pending||!state||state.active!==id||state.revision!==revision)return false
      pendingId=id+'-'+(++seq)
      const command:EngineCommand={...intent,revision,commandId:pendingId}
      publish({...view,pending:true,error:null})
      watch()
      socket.emit('action',command)
      return true
    },
    ackEvents(revision:number){
      if(view.events.some(e=>e.revision<=revision))publish({...view,events:view.events.filter(e=>e.revision>revision)})
    },
    reconnect(){socket.disconnect().connect()},
    close(){clear();socket.removeAllListeners();socket.disconnect()}
  }
}
