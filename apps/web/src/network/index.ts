import {useEffect,useRef,useState} from 'react'
import {connectRoom,initial,type View} from './session'
export type {RoomState} from './session'

export function useGameRoom(room:string){
  const session=useRef<ReturnType<typeof connectRoom>|null>(null)
  const [data,setData]=useState<{room:string;view:View}>()
  useEffect(()=>{
    const current=connectRoom(room,view=>setData({room,view}))
    session.current=current
    return ()=>{current.close();session.current=null}
  },[room])
  const view=data?.room===room?data.view:initial
  const {id,state}=view
  const revision=state?.revision
  return {
    ...view,online:!!state,active:!!id&&state?.active===id,
    hand:state?.players.find(p=>p.id===id)?.hand??[],
    remaining:state?.remaining??0,drawn:state?.drawn??false,
    draw:()=>session.current?.send({type:'draw'},revision),
    end:()=>session.current?.send({type:'end'},revision),
    move:(to:string)=>session.current?.send({type:'move',to},revision),
    openDoor:(doorId:string)=>session.current?.send({type:'open_door',doorId},revision),
    reconnect:()=>session.current?.reconnect(),
    ackEvents:(revision:number)=>session.current?.ackEvents(revision)
  }
}
