import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useFrame, useThree, type ThreeElements } from '@react-three/fiber'
import * as THREE from 'three'

const _pos = new THREE.Vector3()
const _camPos = new THREE.Vector3()
const _camDir = new THREE.Vector3()

function projectToScreen(
  el: THREE.Object3D,
  camera: THREE.Camera,
  size: { width: number; height: number },
): [number, number] {
  _pos.setFromMatrixPosition(el.matrixWorld)
  _pos.project(camera)
  const halfW = size.width / 2
  const halfH = size.height / 2
  return [_pos.x * halfW + halfW, -(_pos.y * halfH) + halfH]
}

function isBehindCamera(el: THREE.Object3D, camera: THREE.Camera): boolean {
  _pos.setFromMatrixPosition(el.matrixWorld)
  _camPos.setFromMatrixPosition(camera.matrixWorld)
  _pos.sub(_camPos)
  camera.getWorldDirection(_camDir)
  return _pos.angleTo(_camDir) > Math.PI / 2
}

function computeZIndex(
  el: THREE.Object3D,
  camera: THREE.Camera,
  zIndexRange: readonly [number, number],
): number | undefined {
  if (
    camera instanceof THREE.PerspectiveCamera ||
    camera instanceof THREE.OrthographicCamera
  ) {
    _pos.setFromMatrixPosition(el.matrixWorld)
    _camPos.setFromMatrixPosition(camera.matrixWorld)
    const dist = _pos.distanceTo(_camPos)
    const a = (zIndexRange[1] - zIndexRange[0]) / (camera.far - camera.near)
    const b = zIndexRange[1] - a * camera.far
    return Math.round(a * dist + b)
  }
  return undefined
}

export interface HtmlProps extends Omit<ThreeElements['group'], 'children'> {
  readonly children?: ReactNode
  readonly center?: boolean
  readonly className?: string
  readonly style?: CSSProperties
  readonly zIndexRange?: readonly [number, number]
  readonly eps?: number
}

/**
 * React-19-safe drop-in replacement for @react-three/drei's <Html>.
 *
 * Avoids the React 19 error "Attempted to synchronously unmount a root while
 * React was already rendering" by keeping the DOM target stable and deferring
 * nested root.unmount() via queueMicrotask after cleanup.
 */
export function Html({
  children,
  center = false,
  className,
  style,
  zIndexRange = [16777271, 0],
  eps = 0.001,
  ...groupProps
}: HtmlProps) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)

  const groupRef = useRef<THREE.Group>(null)
  const rootRef = useRef<Root | null>(null)
  const oldPosRef = useRef<[number, number]>([Number.NaN, Number.NaN])
  const oldZoomRef = useRef<number>(Number.NaN)
  const visibleRef = useRef<boolean>(true)
  const [el] = useState<HTMLDivElement>(() => document.createElement('div'))

  // Stable DOM host: gl.domElement.parentNode never flips mid-mount like events.connected
  const target = gl.domElement.parentNode

  useLayoutEffect(() => {
    if (!target || !groupRef.current) return

    const currentRoot = createRoot(el)
    rootRef.current = currentRoot

    scene.updateMatrixWorld()
    groupRef.current.updateWorldMatrix(true, false)
    const vec = projectToScreen(groupRef.current, camera, size)
    el.style.cssText = `position:absolute;top:0;left:0;transform:translate3d(${vec[0]}px,${vec[1]}px,0);transform-origin:0 0;`
    const z = computeZIndex(groupRef.current, camera, zIndexRange)
    if (z !== undefined) el.style.zIndex = `${z}`

    target.appendChild(el)
    oldPosRef.current = vec
    oldZoomRef.current = camera.zoom

    return () => {
      rootRef.current = null
      if (el.parentNode) {
        el.parentNode.removeChild(el)
      }
      // Defer unmount so React 19 finishes its current render/commit phase cleanly
      queueMicrotask(() => {
        currentRoot.unmount()
      })
    }
    // Intentionally mount/unmount the nested root only when the host container changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, el])

  const innerStyle = useMemo<CSSProperties>(
    () => ({
      position: 'absolute',
      transform: center ? 'translate3d(-50%,-50%,0)' : 'none',
      ...style,
    }),
    [center, style],
  )

  useLayoutEffect(() => {
    rootRef.current?.render(
      <div className={className} style={innerStyle}>
        {children}
      </div>,
    )
  })

  useFrame(() => {
    const group = groupRef.current
    if (!group) return

    camera.updateMatrixWorld()
    group.updateWorldMatrix(true, false)
    const vec = projectToScreen(group, camera, size)

    if (
      Math.abs(oldZoomRef.current - camera.zoom) > eps ||
      Math.abs(oldPosRef.current[0] - vec[0]) > eps ||
      Math.abs(oldPosRef.current[1] - vec[1]) > eps
    ) {
      const nextVisible = !isBehindCamera(group, camera)
      if (visibleRef.current !== nextVisible) {
        el.style.display = nextVisible ? 'block' : 'none'
        visibleRef.current = nextVisible
      }
      const z = computeZIndex(group, camera, zIndexRange)
      if (z !== undefined) el.style.zIndex = `${z}`
      el.style.transform = `translate3d(${vec[0]}px,${vec[1]}px,0)`
      oldPosRef.current = vec
      oldZoomRef.current = camera.zoom
    }
  })

  return <group {...groupProps} ref={groupRef} />
}
