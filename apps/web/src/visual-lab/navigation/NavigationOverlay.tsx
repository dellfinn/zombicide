import {useMemo,useState} from 'react'
import {Html,Line} from '@react-three/drei'
import {getAccessibleZones,type NavigationGraph} from '../../../../../packages/engine/navigation/index.ts'
import {inspectZone,zonePoint} from './layout'

export interface NavigationOverlayProps {
  graph:NavigationGraph
  zoneId:string
  enabled:boolean
  onMove:(to:string)=>void
}

export function NavigationOverlay({graph,zoneId,enabled,onMove}:NavigationOverlayProps){
  const [hover,setHover]=useState<string|null>(null)
  const destinations=useMemo(()=>new Set(getAccessibleZones(graph,zoneId)),[graph,zoneId])
  const info=hover?inspectZone(graph,zoneId,hover):null
  const path=info?.path.map(zonePoint).filter(point=>point!==null)??[]
  return <group>
    {info && path.length>1 && path.length===info.path.length &&
      <Line points={path.map(([x,,z])=>[x,.06,z])} color="#ffe5a5" lineWidth={2} dashed dashSize={.26} gapSize={.16}/>}
    {Object.keys(graph.zones).map(id=>{
      const point=zonePoint(id)
      if(!point)return null
      const current=zoneId===id, allowed=enabled&&destinations.has(id), hot=id===hover
      const color=current?'#6cc9ff':allowed?'#70f6a9':hot&&info?.obstacle?'#f46042':'#ffe5a5'
      return <group key={id} position={point}>
        <mesh rotation-x={-Math.PI/2}
          onPointerOver={()=>setHover(id)}
          onPointerOut={()=>setHover(old=>old===id?null:old)}
          onClick={e=>{if(e.delta<5&&e.button===0&&allowed)onMove(id)}}>
          <planeGeometry args={[3.96,3.96]}/>
          <meshBasicMaterial color={color} transparent opacity={hot ? .26 : current ? .16 : allowed ? .12 : 0} depthWrite={false}/>
        </mesh>
        {(current||allowed||hot)&&<mesh rotation-x={-Math.PI/2} position-y={.005}>
          <ringGeometry args={[2.64,2.72,4,1,Math.PI/4]}/>
          <meshBasicMaterial color={color} transparent opacity={.87} depthWrite={false}/>
        </mesh>}
        {(hot||allowed)&&<Html center position={[0,.09,1.36]} zIndexRange={[4,1]} style={{pointerEvents:'none'}}>
          <div style={{color,whiteSpace:'nowrap',font:'bold 12px system-ui',padding:'3px 7px',borderRadius:5,background:'#101717e8'}}>
            {allowed?'→ ':current?'◆ ':'× '}{id.toUpperCase()}
            {hot&&info&&<> · {current?'Atual':info.cost===null?'Sem passo direto':enabled?'Custo '+info.cost:'Indisponível'} · {info.visible?'Visível':'Sem visão'}</>}
          </div>
        </Html>}
      </group>
    })}
  </group>
}
