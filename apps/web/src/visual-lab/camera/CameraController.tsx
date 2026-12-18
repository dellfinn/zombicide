import {createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,type ComponentRef,type PropsWithChildren} from 'react'
import {useThree,useFrame} from '@react-three/fiber'
import {OrbitControls} from '@react-three/drei'
import {MathUtils,MOUSE,TOUCH,Vector3} from 'three'
import {fitZoom} from './framing'

type Point={x:number;z:number}
export interface BoardCamera {
  resetCamera():void
  fitBoard():void
  focusZone(p:Point):void
  focusEntity(p:Point):void
  rotateBy(radians:number):void
  zoomBy(factor:number):void
}

const Context=createContext<{current:BoardCamera|null}|null>(null)
export function CameraProvider({children}:PropsWithChildren){
  const api=useRef<BoardCamera|null>(null)
  return <Context.Provider value={api}>{children}</Context.Provider>
}
export function useBoardCamera():BoardCamera{
  const api=useContext(Context)
  if(!api)throw Error('Envolva a mesa e o painel em CameraProvider.')
  return useMemo(()=>({
    resetCamera:()=>api.current?.resetCamera(),
    fitBoard:()=>api.current?.fitBoard(),
    focusZone:p=>api.current?.focusZone(p),
    focusEntity:p=>api.current?.focusEntity(p),
    rotateBy:r=>api.current?.rotateBy(r),
    zoomBy:k=>api.current?.zoomBy(k),
  }),[api])
}

// Remember crossed thresholds even if the pointer returns to the press location.
function guardClick(canvas:HTMLCanvasElement){
  const down=new Map<number,[number,number]>()
  let moved=false
  const press=(e:PointerEvent)=>{
    moved=down.size>0
    down.set(e.pointerId,[e.clientX,e.clientY])
  }
  const track=(e:PointerEvent)=>{
    const p=down.get(e.pointerId)
    if(p && Math.hypot(e.clientX-p[0],e.clientY-p[1])>5)moved=true
  }
  const release=(e:PointerEvent)=>{track(e);down.delete(e.pointerId)}
  const click=(e:MouseEvent)=>{
    if(moved && e.detail && e.target===canvas)e.stopImmediatePropagation()
  }
  canvas.addEventListener('pointerdown',press,true)
  window.addEventListener('pointermove',track,true)
  window.addEventListener('pointerup',release,true)
  window.addEventListener('pointercancel',release,true)
  window.addEventListener('click',click,true)
  return ()=>{
    canvas.removeEventListener('pointerdown',press,true)
    window.removeEventListener('pointermove',track,true)
    window.removeEventListener('pointerup',release,true)
    window.removeEventListener('pointercancel',release,true)
    window.removeEventListener('click',click,true)
  }
}

const mouse={LEFT:MOUSE.PAN,RIGHT:MOUSE.ROTATE,MIDDLE:MOUSE.DOLLY}
const touches={ONE:TOUCH.PAN,TWO:TOUCH.DOLLY_ROTATE}

export interface CameraControllerProps {
  width?:number
  depth?:number
  /** Inclinação em radianos a partir da vertical. */
  tilt?:number
  enabled?:boolean
}
export function CameraController({width=12,depth=12,tilt=0.38,enabled=true}:CameraControllerProps){
  const {camera,size,gl,invalidate}=useThree()
  const api=useContext(Context)
  const controls=useRef<ComponentRef<typeof OrbitControls>>(null)
  const goal=useRef<Vector3|null>(null)
  const zoom=fitZoom(size.width,size.height,width,depth)
  const min=zoom*0.5, max=zoom*5
  useEffect(()=>enabled?guardClick(gl.domElement):undefined,[gl,enabled])
  useLayoutEffect(()=>{
    const orbit=controls.current!
    const project=(k:number)=>{
      camera.zoom=MathUtils.clamp(k,min,max)
      camera.updateProjectionMatrix()
      invalidate()
    }
    const reset=()=>{
      goal.current=null
      orbit.target.set(0,0,0)
      camera.position.setFromSphericalCoords(2*Math.max(width,depth),MathUtils.clamp(tilt,0.001,1.1),0)
      project(zoom)
      orbit.update()
    }
    const focus=({x,z}:Point)=>{
      goal.current=new Vector3(MathUtils.clamp(x,-width/2,width/2),0,MathUtils.clamp(z,-depth/2,depth/2))
      invalidate()
    }
    if(api)api.current={
      resetCamera:reset,fitBoard:reset,focusEntity:focus,focusZone:focus,
      zoomBy:k=>project(camera.zoom*k),
      rotateBy:r=>orbit.setAzimuthalAngle(orbit.getAzimuthalAngle()+r)
    }
    reset()
    return ()=>{if(api)api.current=null}
  },[camera,width,depth,tilt,zoom,min,max,api,invalidate])

  const delta=useMemo(()=>new Vector3(),[])
  useFrame((_,dt)=>{
    const orbit=controls.current
    if(!orbit || !enabled)return
    const t=orbit.target
    delta.set(MathUtils.clamp(t.x,-width/2,width/2),0,MathUtils.clamp(t.z,-depth/2,depth/2))
    if(goal.current){
      delta.lerp(goal.current,1-Math.exp(-10*Math.min(dt,0.08)))
      if(delta.distanceToSquared(goal.current)<0.00001){
        delta.copy(goal.current)
        goal.current=null
      }
      invalidate()
    }
    delta.sub(t)
    t.add(delta)
    camera.position.add(delta)
  })
  return <OrbitControls ref={controls} domElement={gl.domElement} enabled={enabled} makeDefault
    screenSpacePanning={false} mouseButtons={mouse} touches={touches}
    minPolarAngle={0.001} maxPolarAngle={1.1} minZoom={min} maxZoom={max}
    dampingFactor={0.17} rotateSpeed={0.65} onStart={()=>{goal.current=null}}/>
}
