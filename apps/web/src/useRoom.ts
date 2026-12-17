import {useEffect,useRef,useState} from 'react'
import {io,type Socket} from 'socket.io-client'

type Snapshot = {
  players:{id:string,hand:string[]}[]
  active:string
  revision:number
  remaining:number
  drawn:boolean
}

export function useRoom(){
  const socket = useRef<Socket|null>(null)
  const [state,setState] = useState<Snapshot>()
  useEffect(()=>{
    const room = new URLSearchParams(location.search).get('sala') || 'cinzas'
    const client = io()
    socket.current = client
    client.on('connect',()=>client.emit('join',{room}))
    client.on('state',setState)
    client.on('disconnect',()=>setState(undefined))
    client.on('denied',message=>console.warn(message))
    return ()=>{client.disconnect()}
  },[])
  const id = socket.current?.id
  const active = !!state && state.active === id
  function action(type:'draw'|'end'){
    if(active) socket.current?.emit('action',{type,revision:state.revision})
  }
  return {
    active,drawn:state?.drawn,online:!!state,
    hand:state?.players.find(p=>p.id===id)?.hand ?? [],
    remaining:state?.remaining ?? 0,
    draw:()=>action('draw'),end:()=>action('end')
  }
}
