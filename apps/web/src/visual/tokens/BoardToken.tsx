import {Html} from '@react-three/drei'
import {ArrowDownToLine,ArrowUpFromLine,Check,Crown,DoorClosed,DoorOpen,Flame,Hand,Package,Star,Target,Volume2} from 'lucide-react'
import {intentOf,type Token,type TokenIntent} from './types'

const symbols={
  door:[DoorClosed,'Porta fechada','#ed9980'],
  objective:[Target,'Objetivo','#fee285'],
  interaction:[Hand,'Interação','#ffbe71'],
  entry:[ArrowDownToLine,'Entrada','#ff8677'],
  exit:[ArrowUpFromLine,'Saída','#74efcb'],
  noise:[Volume2,'Ruído','#90cfff'],
  danger:[Flame,'Perigo','#ff8257'],
  resource:[Package,'Recurso','#d5b677'],
  special:[Star,'Área especial','#c6a2ff'],
  firstPlayer:[Crown,'Primeiro jogador','#f9d267'],
} as const

export interface TokenProps {token:Token;onIntent?:(event:TokenIntent)=>void}

function Gate({open}:{open:boolean}){
  return <>
    {[-.65,.65].map(x=><mesh key={x} position={[x,.27,0]} castShadow>
      <boxGeometry args={[.16,.54,.24]}/><meshStandardMaterial color="#928a77"/>
    </mesh>)}
    <group position={[-.58,0,0]} rotation-y={open?-Math.PI/2:0}>
      <mesh position={[.58,.23,0]} castShadow>
        <boxGeometry args={[1.16,.46,.12]}/><meshStandardMaterial color="#784626"/>
      </mesh>
      <mesh position={[.58,.46,0]}>
        <boxGeometry args={[1.16,.04,.14]}/><meshStandardMaterial color={open?'#62ccb1':'#e3866a'}/>
      </mesh>
    </group>
  </>
}

export function BoardToken({token,onIntent}:TokenProps){
  if(token.visible===false)return null
  const [Icon,title,color]=token.state==='open'?[DoorOpen,'Porta aberta','#74efcb'] as const:
    token.state==='complete'?[Check,'Concluído','#74efcb'] as const:symbols[token.kind]
  const label=token.label??title
  const door=token.kind==='door'
  const clickable=Boolean(token.interactive && onIntent)
  return <group position={token.position} scale={token.scale??1} rotation-y={-(token.rotation??0)*Math.PI/180}
    onClick={clickable?event=>{
      const intent=intentOf(token,event.delta)
      if(intent){event.stopPropagation();onIntent?.(intent)}
    }:undefined}>
    {door?<Gate open={token.state==='open'}/>:<mesh position-y={.06}>
      <cylinderGeometry args={[.41,.45,.12,24]}/><meshStandardMaterial color={color}/>
    </mesh>}
    <Html center position={[0,door ? .58 : .13,0]} zIndexRange={[2,1]} style={{pointerEvents:'none'}}>
      <span role="img" aria-label={label+(token.quantity===undefined?'':' × '+token.quantity)}
        style={{display:'flex',alignItems:'center',gap:3,border:'1px solid '+color,borderRadius:14,padding:4,
          background:'#101b19',color,font:'bold 12px system-ui',opacity:token.state==='inactive' ? .6 : 1}}>
        {token.image?<img width={18} height={18} src={token.image} alt="" style={{objectFit:'contain'}}/>:<Icon size={16}/>}
        {token.quantity}
      </span>
    </Html>
  </group>
}

export function TokenLayer({tokens,onIntent}:{tokens:readonly Token[];onIntent?:TokenProps['onIntent']}){
  return <>{tokens.map(token=><BoardToken key={token.id} token={token} onIntent={onIntent}/>)}</>
}
