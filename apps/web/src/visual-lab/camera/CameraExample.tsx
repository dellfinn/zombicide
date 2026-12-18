import {Canvas} from '@react-three/fiber'
import {CameraController,CameraProvider,useBoardCamera} from './CameraController'

function ExampleControls(){
  const camera=useBoardCamera()
  return <>
    <button onClick={()=>camera.resetCamera()}>Centralizar</button>
    <button onClick={()=>camera.focusEntity({x:4,z:4})}>Focar peça</button>
    <button onClick={()=>camera.rotateBy(Math.PI/2)}>Girar</button>
  </>
}

/** Cena de teste isolada com geometria sintética, sem texturas. */
export function CameraExample(){
  return <CameraProvider>
    <ExampleControls/>
    <div style={{height:400}}>
      <Canvas orthographic frameloop="demand">
        <CameraController/>
        <gridHelper args={[12,3]}/>
        <mesh position={[4,0.5,4]}>
          <boxGeometry/>
          <meshNormalMaterial/>
        </mesh>
      </Canvas>
    </div>
  </CameraProvider>
}
