import {useEffect,useState,type ReactNode} from 'react'
import {SRGBColorSpace,TextureLoader,type Texture} from 'three'
import {faceSize,quarterTurns,type Tile} from './layout'

type Entry={users:number;texture:Texture;ready:Promise<Texture>}
const cache=new Map<string,Entry>()

function acquire(url:string){
  const current=cache.get(url)
  if(current){current.users++;return current}
  let texture!:Texture
  const ready=new Promise<Texture>((resolve,reject)=>{
    texture=new TextureLoader().load(url,resolve,undefined,reject)
    texture.colorSpace=SRGBColorSpace
    texture.anisotropy=4
  })
  const entry={users:1,texture,ready}
  cache.set(url,entry)
  return entry
}

function useFace(url?:string){
  const [face,setFace]=useState<{url:string;texture:Texture|null}>()
  useEffect(()=>{
    if(!url)return
    let active=true
    const entry=acquire(url)
    entry.ready.then(
      texture=>{if(active)setFace({url,texture})},
      ()=>{if(active)setFace({url,texture:null})}
    )
    return ()=>{
      active=false
      if(--entry.users===0){
        entry.texture.dispose()
        cache.delete(url)
      }
    }
  },[url])
  return url && face?.url===url ? face.texture : undefined
}

export function BoardTile({tile,size=4}:{tile:Tile;size?:number}){
  const face=useFace(tile.texture)
  const [w,h]=face?faceSize(size,face.image.width,face.image.height):[size,size]
  const thickness=size*.044
  const tint=face===null?'#873d31':tile.texture?'#272928':'#686055'
  return <group name={tile.id} position={[tile.x,0,tile.z]} rotation-y={-quarterTurns(tile.rotation)*Math.PI/2}>
    <mesh position-y={-thickness/2} receiveShadow>
      <boxGeometry args={[size,thickness,size]}/>
      <meshStandardMaterial color="#312d29" roughness={.92}/>
    </mesh>
    <mesh rotation-x={-Math.PI/2} position-y={.001} receiveShadow>
      <planeGeometry args={[tile.texture?size:size*.986,tile.texture?size:size*.986]}/>
      <meshStandardMaterial color={tint} roughness={.95}/>
    </mesh>
    {face && <mesh rotation-x={-Math.PI/2} position={[(w-size)/2,.003,(h-size)/2]}>
      <planeGeometry args={[w,h]}/>
      <meshBasicMaterial map={face} toneMapped={false}/>
    </mesh>}
  </group>
}

export interface BoardRendererProps {
  tiles:readonly Tile[]
  size?:number
  children?:ReactNode
  lighting?:boolean
}

export function BoardRenderer({tiles,size=4,children,lighting=true}:BoardRendererProps){
  return <group name="board">
    {lighting && <>
      <hemisphereLight args={['#ffefd7','#9da3bc',1.45]}/>
      <directionalLight position={[-8,14,6]} intensity={2.2} color="#fff0d4" castShadow
        shadow-mapSize={[1024,1024]} shadow-normalBias={.03}
        shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={12} shadow-camera-bottom={-12}/>
    </>}
    {tiles.map(tile=><BoardTile key={tile.id} tile={tile} size={size}/>)}
    {children}
  </group>
}
