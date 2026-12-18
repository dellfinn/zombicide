import {Canvas} from '@react-three/fiber'
import {CameraController, CameraProvider, useBoardCamera} from '../visual-lab/camera'
import {BoardRenderer} from '../visual-lab/board'
import {SurvivorMiniature} from '../visual-lab/survivors'
import {EnemyGroup} from '../visual-lab/enemies'
import {NavigationOverlay} from '../visual-lab/navigation'
import type {RoomState} from '../network'
import {getAccessibleZones} from '../../../../packages/engine/navigation/connections'
import styles from './scene.module.css'

const tiles=Array.from({length:9},(_,i)=>({id:'z'+i,x:(i%3-1)*4,z:(Math.floor(i/3)-1)*4}))
const colors=['#dea94f','#36c6bd','#bf92e9','#ee8366']
export const label=(zone:string)=>zone.toUpperCase()
type Props={state:RoomState,id:string,enabled:boolean,move:(zone:string)=>void}

function Controls(){
  const cam=useBoardCamera()
  return <div className={styles.controls}>
    <button aria-label="Aproximar" onClick={()=>cam.zoomBy(1.25)}>+</button>
    <button aria-label="Afastar" onClick={()=>cam.zoomBy(.8)}>−</button>
    <button aria-label="Girar mapa" onClick={()=>cam.rotateBy(Math.PI/2)}>↻</button>
    <button onClick={()=>cam.resetCamera()}>Centralizar</button>
  </div>
}

export function Scene({state,id,enabled,move}:Props){
  const {entities,graph}=state.navigation
  const own=entities[id]
  if(!own)return <p>Carregando posição…</p>
  const canMove=enabled && own.actionsRemaining>0
  return <CameraProvider>
    <div className={styles.world}>
      <Canvas orthographic shadows dpr={[1,1.5]} frameloop="demand" camera={{position:[0,16,8],near:.1,far:200}} fallback={<p>WebGL indisponível. Use os botões de movimento.</p>}>
        <CameraController/>
        <BoardRenderer tiles={tiles}>
          <NavigationOverlay graph={graph} zoneId={own.zoneId} enabled={canMove} onMove={move}/>
          {state.players.map(({id:pid},i)=>{
            const entity=entities[pid]
            const tile=tiles.find(t=>t.id===entity.zoneId)
            if(!tile)return null
            const group=state.players.filter(p=>entities[p.id].zoneId===entity.zoneId)
            return <SurvivorMiniature key={pid} position={[tile.x,0,tile.z]} color={colors[i%colors.length]} count={group.length} slot={group.findIndex(p=>p.id===pid)} selected={pid===id} active={pid===state.active}/>
          })}
          {state.enemies.map((count,i)=>count>0&&tiles[i]?<EnemyGroup key={i} count={count} position={[tiles[i].x,0,tiles[i].z-1.18]}/>:null)}
        </BoardRenderer>
      </Canvas>
      <Controls/>
      <div className={styles.moves}>
        <strong data-testid="my-zone">{label(own.zoneId)}</strong>
        {getAccessibleZones(graph,own.zoneId).map(z=><button key={z} disabled={!canMove} onClick={()=>move(z)}>Mover para {label(z)}</button>)}
      </div>
    </div>
  </CameraProvider>
}
