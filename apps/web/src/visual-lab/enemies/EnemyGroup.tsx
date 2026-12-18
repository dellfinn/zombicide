import { useFrame, useThree } from '@react-three/fiber'
import { Html } from '@react-three/drei'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { formation } from './layout'

const coats = { common:'#983639', fast:'#d67523', heavy:'#546579', special:'#8042a8', boss:'#391a2a' }
export type EnemyGroupProps = {
  position:[number,number,number]
  count:number
  kind?:keyof typeof coats
  facing?:number
  selected?:boolean
  action?:'idle'|'attack'|'remove'
  onClick?:()=>void
}

function sculpt(kind:keyof typeof coats, selected:boolean) {
  const parts:T.BufferGeometry[]=[]
  function add(g:T.BufferGeometry, color:string, x:number,y:number,z:number, pitch=0) {
    const part=g.index ? g.toNonIndexed() : g
    part.rotateX(pitch).translate(x,y,z)
    part.deleteAttribute('uv')
    const paint=new T.Color(color)
    const rgb=new Float32Array(3*part.getAttribute('position').count)
    for(let i=0;i<rgb.length;i+=3) paint.toArray(rgb,i)
    part.setAttribute('color', new T.BufferAttribute(rgb,3))
    parts.push(part)
  }
  const skin='#9bb376', black='#201a22', gold='#dea755'
  const width=kind==='fast' ? .16 : (kind==='heavy' || kind==='boss') ? .265 : .21
  add(new T.CylinderGeometry(.43,.48,.1,16),selected?'#ffdf62':'#d02937',0,.05,0)
  add(new T.CylinderGeometry(.41,.42,.05,16),black,0,.12,0)
  for(const sign of [-1,1]){
    add(new T.BoxGeometry(.14,.42,.16),black,sign*.12,.35,sign*.06,sign*.22)
    add(new T.BoxGeometry(.12,.48,.12),skin,sign*(width+.04),.86,.185,-1.15+sign*.33)
    add(new T.DodecahedronGeometry(.13),kind==='heavy'?gold:coats[kind],sign*width,.95,.015)
  }
  add(new T.CylinderGeometry(width,.24,.55,7),coats[kind],0,.75,0,.16)
  add(new T.CylinderGeometry(width+.018,.245,.075,7),black,0,.64,0)
  add(new T.DodecahedronGeometry(.244),kind==='special'?'#ece4cd':skin,0,1.20,.12,.23)
  add(new T.BoxGeometry(.28,.10,.10),black,0,1.20,.29)
  for(const sign of [-1,1]){
    add(new T.BoxGeometry(.062,.043,.03),'#ff773e',sign*.086,1.21,.343)
    if(kind==='boss') add(new T.ConeGeometry(.1,.34,6),gold,sign*.16,1.41,.08)
  }
  const geometry=mergeGeometries(parts)
  geometry.computeVertexNormals()
  return geometry
}

export function EnemyGroup({position,count,kind='common',facing=0,selected=false,action='idle',onClick}:EnemyGroupProps){
  const mesh=useRef<T.InstancedMesh>(null)
  const geometry=useMemo(()=>sculpt(kind,selected),[kind,selected])
  const {offsets,scale}=useMemo(()=>formation(count),[count])
  const motion=useRef({spawn:true,t:0,x:position[0],y:position[1],z:position[2]})
  const invalidate=useThree(s=>s.invalidate)
  const [x,y,z]=position
  useLayoutEffect(()=>()=>geometry.dispose(),[geometry])
  useLayoutEffect(()=>{
    if(!mesh.current)return
    const cursor=new T.Object3D()
    cursor.scale.setScalar(scale)
    offsets.forEach(([dx,dz],i)=>{
      cursor.position.set(dx,0,dz)
      cursor.rotation.y=facing
      cursor.updateMatrix()
      mesh.current!.setMatrixAt(i,cursor.matrix)
    })
    mesh.current.computeBoundingSphere()
    motion.current.t=0
    invalidate()
  },[offsets,scale,facing,action,x,y,z,invalidate])
  useFrame((_,delta)=>{
    if(!mesh.current)return
    const m=motion.current
    m.t=Math.min(1,m.t+delta/.33)
    const wave=Math.sin(m.t*Math.PI)
    const lunge=action==='attack'?wave*.35:0
    m.x=T.MathUtils.lerp(m.x,x,m.t)
    m.y=T.MathUtils.lerp(m.y,y,m.t)
    m.z=T.MathUtils.lerp(m.z,z,m.t)
    mesh.current.position.set(m.x+Math.sin(facing)*lunge,m.y,m.z+Math.cos(facing)*lunge)
    mesh.current.scale.y=action==='remove'?1-m.t:action==='attack'?1-wave*.13:m.spawn?m.t:1
    if(m.t<1)invalidate()
    else m.spawn=false
  })
  if(!offsets.length)return null
  return <>
    <instancedMesh key={offsets.length} ref={mesh} args={[geometry,undefined,offsets.length]} castShadow
      onClick={onClick?event=>{event.stopPropagation();onClick()}:undefined}>
      <meshStandardMaterial vertexColors flatShading roughness={.88}/>
    </instancedMesh>
    {count>1&&action!=='remove'&&<Html center position={[x,y+1.7*scale,z]} style={{pointerEvents:'none'}}>
      <span style={{background:'#601825',color:'#ffe2b5',border:'1px solid #dea755',padding:'2px 6px',borderRadius:12,font:'bold 13px system-ui'}}>×{count}</span>
    </Html>}
  </>
}
