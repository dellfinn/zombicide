import {useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {useFrame, useThree} from '@react-three/fiber'
import {Html} from '@react-three/drei'
import {Vector3, type Group} from 'three'
import {formationOffset} from './layout'

type XYZ = [number,number,number]
export interface SurvivorMiniatureProps {
  position: XYZ
  color: string
  selected?: boolean
  onClick?: ()=>void
  active?: boolean
  name?: string
  health?: number
  actions?: number
  yaw?: number
  scale?: number
  slot?: number
  count?: number
  reducedMotion?: boolean
  animation?: 'attack'|'interact'|'damage'
  eventId?: string | number
  children?: ReactNode
}

const steel='#95adbd', brass='#daa959', leather='#583328', dark='#202338'
function Part({at,size,tint,kind='box',tilt=0}:{
  at:XYZ;size:XYZ;tint:string;kind?:'box'|'round'|'disc'|'flare';tilt?:number
}){
  return <mesh castShadow position={at} scale={size} rotation-z={tilt}>
    {kind==='round'?<sphereGeometry args={[.5,10,7]}/>:
     kind==='disc'?<cylinderGeometry args={[.5,.5,1,16]}/>:
     kind==='flare'?<cylinderGeometry args={[.31,.5,1,10]}/>:<boxGeometry/>}
    <meshStandardMaterial color={tint} flatShading metalness={tint===steel||tint===brass?.35:0} roughness={.65}/>
  </mesh>
}

function Warden({color}:{color:string}){
  return <>
    <Part at={[0,.72,-.14]} size={[.68,.83,.36]} kind="flare" tint={color}/>
    {[-1,1].map(s=><group key={s}>
      <Part at={[s*.135,.36,0]} size={[.19,.46,.21]} tint={leather} kind="disc"/>
      <Part at={[s*.135,.22,.04]} size={[.21,.16,.31]} tint={dark}/>
      <Part at={[s*.305,.91,0]} size={[.19,.38,.22]} tint={leather} kind="disc" tilt={s*.22}/>
      <Part at={[s*.26,1.08,0]} size={[.31,.28,.39]} tint={steel} kind="round"/>
    </group>)}
    <Part at={[0,.64,0]} size={[.58,.31,.48]} tint={color} kind="flare"/>
    <Part at={[0,.94,0]} size={[.58,.51,.43]} tint={steel} kind="round"/>
    <Part at={[0,.78,0]} size={[.51,.09,.43]} tint={leather} kind="disc"/>
    <Part at={[0,.78,.22]} size={[.12,.1,.04]} tint={brass}/>
    <Part at={[0,1.14,0]} size={[.55,.12,.49]} tint={color} kind="disc"/>
    <Part at={[0,1.35,0]} size={[.46,.46,.47]} tint={steel} kind="round"/>
    <Part at={[0,1.32,.07]} size={[.43,.18,.33]} tint={dark} kind="disc"/>
    <Part at={[0,1.39,.04]} size={[.49,.045,.49]} tint={brass} kind="disc"/>
    <Part at={[0,1.41,.145]} size={[.05,.35,.21]} tint={brass}/>
    <group position={[-.29,.87,.28]} rotation-x={-.38}>
      <group rotation-x={Math.PI/2}>
        <Part at={[0,0,0]} size={[.55,.1,.55]} tint={brass} kind="disc"/>
        <Part at={[0,.05,0]} size={[.47,.04,.47]} tint={color} kind="disc"/>
      </group>
      <Part at={[0,0,.08]} size={[.05,.37,.025]} tint={brass}/>
      <Part at={[0,.035,.08]} size={[.28,.05,.025]} tint={brass}/>
    </group>
    <group position={[.35,.84,.16]} rotation-z={-.5}>
      <Part at={[0,-.03,0]} size={[.09,.31,.09]} tint={dark} kind="disc"/>
      <Part at={[0,.1,0]} size={[.29,.065,.1]} tint={brass}/>
      <Part at={[0,.4,0]} size={[.12,.55,.055]} tint={steel}/>
      <Part at={[0,.67,0]} size={[.081,.081,.055]} tint={steel} tilt={Math.PI/4}/>
    </group>
  </>
}

export function SurvivorMiniature({
  position:[x,y,z],color,selected,onClick,active,name,health,actions,
  yaw=0,scale=1,slot=0,count=1,reducedMotion,animation,eventId,children
}:SurvivorMiniatureProps){
  const root=useRef<Group>(null), body=useRef<Group>(null)
  const [dx,dz]=formationOffset(slot,count)
  const tx=x+dx*scale,tz=z+dz*scale
  const [start]=useState<XYZ>(()=>[tx,y,tz])
  const goal=useRef(new Vector3(...start))
  const time=useRef(1)
  const invalidate=useThree(s=>s.invalidate)
  useLayoutEffect(()=>{
    goal.current.set(tx,y,tz)
    invalidate()
  },[tx,y,tz,invalidate])
  useLayoutEffect(()=>{
    time.current=animation&&!reducedMotion?0:1
    invalidate()
  },[animation,eventId,reducedMotion,invalidate])
  useFrame((_,dt)=>{
    const node=root.current, figure=body.current
    if(!node||!figure)return
    const step=Math.min(dt,.06)
    const moving=!reducedMotion&&node.position.distanceToSquared(goal.current)>.0001
    if(moving)node.position.lerp(goal.current,1-Math.exp(-14*step))
    else node.position.copy(goal.current)
    time.current=Math.min(1,time.current+step/.42)
    const pulse=time.current===1?0:Math.sin(Math.PI*time.current)
    figure.rotation.x=pulse*(animation==='damage'?-.31:animation==='attack'?.34:.17)
    figure.rotation.y=animation==='attack'?.56*pulse:0
    if(moving||pulse)invalidate()
  })
  return <group ref={root} name={name} position={start} scale={scale}
    onClick={onClick?e=>{if(e.delta<5){e.stopPropagation();onClick()}}:undefined}>
    <Part at={[0,.06,0]} size={[.94,.12,.94]} tint={color} kind="disc"/>
    <Part at={[0,.122,0]} size={[.82,.04,.82]} tint={dark} kind="disc"/>
    {(selected||active)&&<mesh rotation-x={-Math.PI/2} position-y={.025}>
      <ringGeometry args={[.48,.54,40]}/>
      <meshBasicMaterial color={selected?'#fff3a0':'#80edff'}/>
    </mesh>}
    <group rotation-y={yaw}><group ref={body}>{children??<Warden color={color}/>}</group></group>
    {(name||health!=null||actions!=null)&&<Html center position-y={1.9} style={{pointerEvents:'none'}}>
      <div style={{background:'#101417ed',color:'white',font:'bold 12px system-ui',borderBottom:'3px solid '+color,padding:'3px 6px',borderRadius:4,whiteSpace:'nowrap'}}>
        {name}{health!=null?' ♥ '+health:''}{actions!=null?' ⚡ '+actions:''}
      </div>
    </Html>}
  </group>
}
