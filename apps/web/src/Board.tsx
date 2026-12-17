import {maps} from './maps'
import { Canvas, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { useMemo, useState, useLayoutEffect } from 'react'
import * as T from 'three'

type Props = { level: number; selected: number; onSelect: (i: number) => void }
const pi = Math.PI
const zones = Array.from({length: 9}, (_, i) => [(i%3-1)*5, (Math.floor(i/3)-1)*5])

// Batch the static scenery by primitive, keeping the same draw cost across maps.
function diorama(level: number) {
  let seed = level + 13
  const random = () => (seed = (seed*16807)%2147483647)/2147483647
  const choose = (a:string[]) => a[Math.floor(random()*a.length)]
  const shapes = {
    box: new T.BoxGeometry(),
    drum: new T.CylinderGeometry(1,1,1,12),
    cone: new T.ConeGeometry(1,1,7),
    roof: new T.ConeGeometry(1,1,4).rotateY(pi/4),
    rock: new T.DodecahedronGeometry(1),
    gem: new T.OctahedronGeometry(1),
  }
  type Shape = keyof typeof shapes
  const batches = new Map<Shape, {matrix:T.Matrix4; color:T.Color}[]>()
  const cursor = new T.Object3D()
  const pivot = new T.Matrix4()
  function piece(shape:Shape, color:string, x:number,y:number,z:number,w:number,h:number,d:number, yaw=0,roll=0,pitch=0) {
    cursor.position.set(x,y,z)
    cursor.rotation.set(pitch,yaw,roll,'YXZ')
    cursor.scale.set(w,h,d)
    cursor.updateMatrix()
    if (!batches.has(shape)) batches.set(shape,[])
    batches.get(shape)!.push({matrix:cursor.matrix.clone().premultiply(pivot),color:new T.Color(color)})
  }
  const box = piece.bind(null,'box')
  const drum = (color:string,x:number,y:number,z:number,r:number,h:number) => piece('drum',color,x,y,z,r,h,r)
  const wood='#523728', brass='#d4a65a', iron='#26303b', stone='#818181', light='#ffca66'
  box('#291e1a',0,-.52,0,15.7,.9,15.7)
  box(brass,0,-.42,0,15.76,.08,15.76)
  for (const s of [-1,1]) {
    box(wood,0,-.06,s*7.67,15.7,.2,.32)
    box(wood,s*7.67,-.06,0,.32,.2,15.7)
    for(let i=-3;i<=3;i++){
      drum(brass,i*2.5,.05,s*7.67,.069,.055)
      drum(brass,s*7.67,.05,i*2.5,.069,.055)
    }
  }
  function tree(x:number,z:number,h:number) {
    drum(wood,x,h*.21,z,.12,h*.42)
    for(let i=0;i<3;i++){
      const r=h*(.29-.055*i)
      piece('cone',['#183632','#25534a','#417465'][i],x,h*(.44+i*.21),z,r,h*.51,r,i)
    }
  }
  function tower(x:number,z:number,h:number) {
    const roof = choose(['#854234','#9b5039','#324759'])
    box(stone,x,h/2,z,2.3,h,2.3)
    box('#aa906e',x,h*.75,z,2.45,h*.46,2.45)
    for(const y of [.15,h*.52,h]) box(wood,x,y,z,2.56,.17,2.56)
    for (const s of [-1,1]){
      for(const a of [-1,0,1]){
        box(wood,x+s*1.22,h*.75,z+a*1.16,.12,h*.52,.12)
        box(wood,x+a*1.16,h*.75,z+s*1.22,.12,h*.52,.12)
      }
      for(const a of [-.58,.58]){
        box(light,x+a,h*.76,z+s*1.24,.39,.45,.06)
        box(light,x+s*1.24,h*.76,z+a,.06,.45,.39)
        box(wood,x+a,h*.76,z+s*1.28,.05,.46,.04)
      }
    }
    box(wood,x,.58,z+1.16,.74,1.16,.08)
    for(let j=0;j<4;j++){
      const r=2.14-j*.44
      piece('roof',j%2?roof:'#633632',x,h+.78+j*.15,z,r,r*.74,r)
    }
    box(stone,x+.73,h+.75,z-.59,.47,1.5,.5)
    box(iron,x+.73,h+1.52,z-.59,.58,.15,.62)
    drum(brass,x,h+1.7,z,.063,.6)
    box('#b52f27',x+.34,h+1.86,z,.65,.32,.06)
  }
  function lantern(x:number,z:number){
    drum(iron,x,.83,z,.075,1.66)
    drum(brass,x,1.57,z,.21,.13)
    piece('gem','#ffb730',x,1.86,z,.23,.42,.23)
    piece('cone',iron,x,2.16,z,.29,.32,.29)
  }
  zones.forEach(([x,z],i)=>{
    const tile = maps[level-1][i]
    seed = 101 + tile.id
    pivot.makeTranslation(x,0,z).multiply(new T.Matrix4().makeRotationY(tile.rotation*pi/2)).multiply(new T.Matrix4().makeTranslation(-x,0,-z))
    const corner = i%2===0 && i!==4
    const paving=corner?['#414c40','#58634b','#576048']:['#696969','#73716a','#625f59','#7c7973','#63696b']
    box('#343333',x,-.04,z,4.98,.1,4.98)
    for(let r=0;r<12;r++)for(let c=0;c<8;c++){
      box(choose(paving),x+(c-3.5)*.62,.027,z+(r-5.5)*.414,.597,.045+random()*.04,.393,random()*.028)
    }
    for(const a of [-1,1])for(const b of [-1,1]){
      box(brass,x+a*2.31,.09,z+b*2.31,.18,.03,.18,pi/4)
    }
    if(corner){
      if(tile.face==='B'){
        for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)tree(x+a*1.37,z+b*1.41,1.45+random()*1.86)
      }else{
        tower(x,z,z>0?2.07:2.7)
        tree(x+Math.sign(x)*1.72,z+.97,1.95)
      }
      lantern(x-Math.sign(x)*1.85,z-Math.sign(z)*1.83)
      for(let j=0;j<18;j++){
        const r=.1+random()*.31
        piece('rock',choose(['#3f593a','#75834d','#344932']),x+random()*4-2,.18,z+(j%2?1:-1)*1.88,r,r*.88,r)
      }
    }else if(i===4){
      drum(stone,0,.21,0,1.37,.3)
      drum('#245962',0,.38,0,1.14,.04)
      for(let j=0;j<12;j++)box('#999285',1.24*Math.sin(j*pi/6),.45,1.24*Math.cos(j*pi/6),.63,.24,.25,j*pi/6)
      drum(stone,0,.84,0,.27,.91)
      drum('#b7ac95',0,1.26,0,.6,.16)
      piece('gem','#49d8c7',0,1.87,0,.34,.61,.34)
    }else{
      const side=i<4?-1:1
      for(let j=0;j<3;j++){
        const bx=x+side*(1.69-.62*(j%2)), bz=z+side*(1.73-.63*Math.floor(j/2))
        drum('#895431',bx,.44,bz,.3,.76)
        for(const y of [.2,.65])drum(iron,bx,y,bz,.31,.1)
      }
    }
  })
  pivot.identity()
  function pawn(x:number,z:number,kind:'warrior'|'ranger'|'dead') {
    const foe=kind==='dead', ranger=kind==='ranger'
    const accent=foe?'#c52c39':ranger?'#26c8ae':'#f7b538'
    const coat=foe?'#762535':ranger?'#147568':'#a57131'
    const skin=foe?'#99ac75':'#d3a580'
    drum(iron,x,.15,z,.69,.16)
    drum(accent,x,.245,z,.67,.08)
    drum('#393737',x,.296,z,.55,.04)
    for(const s of [-1,1]){
      box(iron,x+s*.17,.54,z,.22,.49,.3)
      piece('rock',foe?skin:accent,x+s*.35,1.12,z,.21,.22,.23)
      box(foe?skin:coat,x+s*.39,.99,z+.24,.17,.18,.68,0,0,foe?-.23:.54)
    }
    drum(coat,x,.97,z,.34,.65)
    drum(wood,x,.82,z,.36,.1)
    piece('rock',foe?skin:ranger?coat:'#b2b9bc',x,1.58,z,.38,.4,.38)
    box(foe?'#453e31':iron,x,1.55,z+.31,.48,.16,.09)
    for(const s of [-1,1])box(foe?'#ff432c':light,x+s*.11,1.56,z+.363,.08,.06,.04)
    if(!foe){
      box(wood,x+.52,1.21,z+.46,.085,1.92,.085)
      if(ranger)piece('gem',accent,x+.52,2.25,z+.46,.19,.37,.19)
      else{
        box('#ecf3ff',x+.52,1.76,z+.46,.18,1.21,.11)
        box(brass,x+.52,1.16,z+.46,.55,.1,.14)
        piece('rock',brass,x-.41,1,z+.51,.42,.5,.14)
        piece('rock',iron,x-.41,1,z+.57,.33,.41,.12)
        box(accent,x,1.99,z-.05,.13,.27,.51)
      }
    }
  }
  pawn(-.86,5,'warrior')
  pawn(.86,5,'ranger')
  for(const i of [1,3,5]){
    const [x,z]=zones[i]
    pawn(x,z,'dead')
  }
  const group = new T.Group()
  const material = new T.MeshStandardMaterial({flatShading:true})
  batches.forEach((items,shape)=>{
    const mesh=new T.InstancedMesh(shapes[shape],material,items.length)
    items.forEach(({matrix,color},i)=>{
      mesh.setMatrixAt(i,matrix)
      mesh.setColorAt(i,color)
    })
    mesh.castShadow=mesh.receiveShadow=true
    mesh.raycast=()=>{}
    group.add(mesh)
  })
  return group
}

function Scene({level,selected,onSelect}:Props){
  const [hover,setHover]=useState(-1)
  const town=useMemo(()=>diorama(level),[level])
  const size=useThree(s=>s.size)
  const fit=Math.min(size.width/21,size.height/19.2)
  const camera=useThree(s=>s.camera)
  useLayoutEffect(()=>{camera.zoom=fit; camera.updateProjectionMatrix()},[camera,fit])
  return <>
    <OrbitControls makeDefault enablePan={false} minZoom={fit*.65} maxZoom={fit*3} maxPolarAngle={1.23} target={[0,.75,0]} />
    <hemisphereLight args={['#fff4ea','#b0bbdc',1.7]}/>
    <directionalLight position={[-8,15,6]} intensity={2.25} color="#ffebc4" castShadow
      shadow-mapSize={[1536,1536]} shadow-normalBias={.032}
      shadow-camera-left={-13} shadow-camera-right={13} shadow-camera-top={13} shadow-camera-bottom={-13}/>
    <primitive object={town}/>
    {zones.map(([x,z],i)=>
      <group key={i} position={[x,.106,z]}>
        <mesh rotation-x={-pi/2} onPointerOver={()=>setHover(i)} onPointerOut={()=>setHover(-1)}
          onClick={event=>{if(event.delta<5)onSelect(i)}}>
          <planeGeometry args={[4.99,4.99]}/>
          <meshBasicMaterial transparent depthWrite={false} color="#ffdc89" opacity={hover===i ? .17 : selected===i ? .1 : 0}/>
        </mesh>
        {(i===selected||i===hover)&&[0,1,2,3].map(j=>
          <group key={j} rotation-y={j*pi/2}>
            <mesh position={[0,.02,2.43]}>
              <boxGeometry args={[4.92,.055,.066]}/>
              <meshBasicMaterial color={i===selected?'#ffcf65':'#fce8b6'}/>
            </mesh>
          </group>
        )}
      </group>
    )}
    {[-1,1].flatMap(x=>[-1,1].map(z=>
      <pointLight key={x+3*z} position={[3.15*x,2,3.17*z]} color="#ff922b" intensity={10} distance={4.5}/>
    ))}
  </>
}

export default function Board(props:Props){
  return <Canvas frameloop="demand" orthographic shadows dpr={[1,1.5]} camera={{position:[5,24,16],near:.1,far:100}} style={{cursor:'grab'}}>
    <Scene {...props}/>
  </Canvas>
}
