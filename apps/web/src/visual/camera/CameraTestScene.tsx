import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useState } from 'react'
import * as THREE from 'three'
import { CameraProvider, useBoardCamera } from './CameraContext'
import { CameraController } from './CameraController'
import styles from './CameraTestScene.module.css'
import { createBoardBoundsFromGrid } from './math'
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  type BoardBounds,
  type WorldVec3,
  type ZoneWorldBounds,
} from './types'

type PresetKey = '1x2' | '2x2' | '3x3'

interface BoardPreset {
  readonly key: PresetKey
  readonly label: string
  readonly columns: number
  readonly rows: number
}

const BOARD_PRESETS: readonly BoardPreset[] = [
  { key: '1x2', label: '1×2', columns: 1, rows: 2 },
  { key: '2x2', label: '2×2', columns: 2, rows: 2 },
  { key: '3x3', label: '3×3', columns: 3, rows: 3 },
]

interface DemoTileZone {
  readonly id: string
  readonly bounds: ZoneWorldBounds
}

interface DemoEntity {
  readonly id: string
  readonly label: string
  readonly position: WorldVec3
  readonly color: string
}

function buildDemoZones(columns: number, rows: number): readonly DemoTileZone[] {
  const zones: DemoTileZone[] = []
  const offsetX = ((columns - 1) * DEFAULT_TILE_SIZE) / 2
  const offsetZ = ((rows - 1) * DEFAULT_TILE_SIZE) / 2

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * DEFAULT_TILE_SIZE - offsetX
      const z = row * DEFAULT_TILE_SIZE - offsetZ
      const id = `zone-${row}-${col}`
      zones.push({
        id,
        bounds: {
          zoneId: id,
          tileId: `tile-${row}-${col}`,
          center: [x, 0, z],
          width: DEFAULT_TILE_SIZE,
          depth: DEFAULT_TILE_SIZE,
        },
      })
    }
  }
  return zones
}

function buildDemoEntities(zones: readonly DemoTileZone[]): readonly DemoEntity[] {
  const first = zones[0]?.bounds.center ?? [0, 0, 0]
  const last = zones[zones.length - 1]?.bounds.center ?? [0, 0, 0]
  return [
    {
      id: 'hero-aldren',
      label: 'Aldren',
      position: [first[0] - 0.8, 0, first[2] + 0.6],
      color: '#e5b24c',
    },
    {
      id: 'hero-liria',
      label: 'Líria',
      position: [last[0] + 0.8, 0, last[2] - 0.6],
      color: '#34b5a0',
    },
  ]
}

interface DemoBoardGeometryProps {
  readonly boardBounds: BoardBounds
  readonly zones: readonly DemoTileZone[]
  readonly entities: readonly DemoEntity[]
  readonly selectedId: string | null
  readonly onSelect: (id: string) => void
  readonly onDragSuppressedClick: () => void
}

function DemoBoardContent({
  boardBounds,
  zones,
  entities,
  selectedId,
  onSelect,
  onDragSuppressedClick,
}: DemoBoardGeometryProps) {
  const camera = useBoardCamera()

  const sharedResources = useMemo(() => {
    const tileGeometry = new THREE.BoxGeometry(
      DEFAULT_TILE_SIZE - 0.12,
      DEFAULT_TILE_THICKNESS,
      DEFAULT_TILE_SIZE - 0.12,
    )
    const overlayGeometry = new THREE.PlaneGeometry(
      DEFAULT_TILE_SIZE - 0.28,
      DEFAULT_TILE_SIZE - 0.28,
    )
    const pawnGeometry = new THREE.CylinderGeometry(0.42, 0.56, 1.2, 12)
    const tileMaterialA = new THREE.MeshStandardMaterial({ color: '#4c443c' })
    const tileMaterialB = new THREE.MeshStandardMaterial({ color: '#3f3832' })
    const overlayIdle = new THREE.MeshBasicMaterial({
      color: '#d4a65a',
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    })
    const overlaySelected = new THREE.MeshBasicMaterial({
      color: '#f2c76e',
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
    return {
      tileGeometry,
      overlayGeometry,
      pawnGeometry,
      tileMaterialA,
      tileMaterialB,
      overlayIdle,
      overlaySelected,
    }
  }, [])

  useEffect(() => {
    return () => {
      sharedResources.tileGeometry.dispose()
      sharedResources.overlayGeometry.dispose()
      sharedResources.pawnGeometry.dispose()
      sharedResources.tileMaterialA.dispose()
      sharedResources.tileMaterialB.dispose()
      sharedResources.overlayIdle.dispose()
      sharedResources.overlaySelected.dispose()
    }
  }, [sharedResources])

  const handleSelectClick = (id: string) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation()
    if (camera.shouldSuppressClick()) {
      onDragSuppressedClick()
      return
    }
    onSelect(id)
  }

  return (
    <>
      <CameraController boardBounds={boardBounds} />
      <hemisphereLight args={['#fff1dc', '#4b556b', 1.4]} />
      <directionalLight position={[-8, 16, 10]} intensity={1.8} color="#ffe4b5" />

      {zones.map((zone, index) => {
        const [x, , z] = zone.bounds.center
        const isSelected = selectedId === zone.id
        return (
          <group key={zone.id} position={[x, 0, z]}>
            {/* Board tile: top surface strictly at Y = 0, thickness in [-0.16, 0] */}
            <mesh
              position={[0, -DEFAULT_TILE_THICKNESS / 2, 0]}
              geometry={sharedResources.tileGeometry}
              material={
                index % 2 === 0
                  ? sharedResources.tileMaterialA
                  : sharedResources.tileMaterialB
              }
            />
            {/* Zone overlay: Y = 0.03 inside shared contract [0.02, 0.06] */}
            <mesh
              position={[0, 0.03, 0]}
              rotation-x={-Math.PI / 2}
              geometry={sharedResources.overlayGeometry}
              material={
                isSelected
                  ? sharedResources.overlaySelected
                  : sharedResources.overlayIdle
              }
              onClick={handleSelectClick(zone.id)}
            />
          </group>
        )
      })}

      {entities.map((entity) => (
        <mesh
          key={entity.id}
          position={[entity.position[0], 0.6, entity.position[2]]}
          geometry={sharedResources.pawnGeometry}
          onClick={handleSelectClick(entity.id)}
        >
          <meshStandardMaterial color={entity.color} />
        </mesh>
      ))}
    </>
  )
}

interface TestHudProps {
  readonly preset: BoardPreset
  readonly onPresetChange: (preset: BoardPreset) => void
  readonly zones: readonly DemoTileZone[]
  readonly entities: readonly DemoEntity[]
  readonly selectedId: string | null
  readonly suppressedClicks: number
}

function CameraTestHud({
  preset,
  onPresetChange,
  zones,
  entities,
  selectedId,
  suppressedClicks,
}: TestHudProps) {
  const camera = useBoardCamera()
  const { pose, dragging, animating } = camera

  return (
    <aside className={styles.hud} data-camera-ignore="true">
      <h2 className={styles.title}>Camera Controller Sandbox</h2>

      <div className={styles.row}>
        {BOARD_PRESETS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`${styles.button} ${
              preset.key === item.key ? styles.buttonActive : ''
            }`}
            onClick={() => onPresetChange(item)}
          >
            Mapa {item.label}
          </button>
        ))}
      </div>

      <div className={styles.row}>
        <button
          type="button"
          className={styles.button}
          onClick={() => camera.fitBoard()}
        >
          Fit Board (F)
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => camera.resetCamera()}
        >
          Reset (R)
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => camera.rotateStep('ccw')}
        >
          Girar -45° (Q)
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => camera.rotateStep('cw')}
        >
          Girar +45° (E)
        </button>
      </div>

      <div className={styles.row}>
        {entities.map((entity) => (
          <button
            key={entity.id}
            type="button"
            className={styles.button}
            onClick={() => camera.focusEntity(entity.position)}
          >
            Focar {entity.label}
          </button>
        ))}
        {zones[0] && (
          <button
            type="button"
            className={styles.button}
            onClick={() => camera.focusZone(zones[0].bounds)}
          >
            Focar Zona 0
          </button>
        )}
      </div>

      <p className={styles.telemetry}>
        Alvo: ({pose.target[0].toFixed(2)}, {pose.target[2].toFixed(2)}) | Zoom:{' '}
        {pose.zoom.toFixed(1)}
        <br />
        Polar: {((pose.polarAngle * 180) / Math.PI).toFixed(1)}° | Azimute:{' '}
        {((pose.azimuthAngle * 180) / Math.PI).toFixed(1)}°
        <br />
        Seleção: {selectedId ?? 'nenhuma'} | Drag bloqueado: {suppressedClicks}
        <br />
        Estado: {dragging ? 'arrastando' : animating ? 'animando' : 'parado'}
      </p>

      <p className={styles.hint}>
        Arrastar esquerdo: pan · Direito ou Shift+arrastar: rotacionar · Scroll/pinça:
        zoom
      </p>
    </aside>
  )
}

/**
 * Independent test scene using simple geometries to validate CameraController,
 * CameraProvider, HUD isolation, and click-vs-drag separation.
 */
export function CameraTestScene() {
  const [preset, setPreset] = useState<BoardPreset>(BOARD_PRESETS[2])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [suppressedClicks, setSuppressedClicks] = useState(0)

  const boardBounds = useMemo(
    () => createBoardBoundsFromGrid(preset.columns, preset.rows),
    [preset.columns, preset.rows],
  )
  const zones = useMemo(
    () => buildDemoZones(preset.columns, preset.rows),
    [preset.columns, preset.rows],
  )
  const entities = useMemo(() => buildDemoEntities(zones), [zones])

  return (
    <CameraProvider>
      <div className={styles.container}>
        <CameraTestHud
          preset={preset}
          onPresetChange={setPreset}
          zones={zones}
          entities={entities}
          selectedId={selectedId}
          suppressedClicks={suppressedClicks}
        />
        <div className={styles.canvasWrap}>
          <Canvas
            frameloop="demand"
            orthographic
            dpr={[1, 1.5]}
            camera={{ position: [5, 24, 16], near: 0.1, far: 200 }}
          >
            <DemoBoardContent
              boardBounds={boardBounds}
              zones={zones}
              entities={entities}
              selectedId={selectedId}
              onSelect={setSelectedId}
              onDragSuppressedClick={() =>
                setSuppressedClicks((count) => count + 1)
              }
            />
          </Canvas>
        </div>
      </div>
    </CameraProvider>
  )
}

export default CameraTestScene
