import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useState } from "react";
import { CameraProvider, useBoardCamera } from "./CameraContext";
import { CameraController } from "./CameraController";
import styles from "./CameraTestScene.module.css";
import {
  BOARD_PRESETS,
  buildDemoEntities,
  buildDemoZones,
  createDemoResources,
  disposeDemoResources,
  type BoardPreset,
  type DemoEntity,
  type DemoTileZone,
} from "./cameraTestHelpers";
import { createBoardBoundsFromGrid } from "./math";
import { DEFAULT_TILE_THICKNESS, type BoardBounds } from "./types";

interface DemoBoardGeometryProps {
  readonly boardBounds: BoardBounds;
  readonly zones: readonly DemoTileZone[];
  readonly entities: readonly DemoEntity[];
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
  readonly onDragSuppressedClick: () => void;
}

function DemoBoardZones({
  zones,
  selectedId,
  res,
  onPick,
}: {
  readonly zones: readonly DemoTileZone[];
  readonly selectedId: string | null;
  readonly res: ReturnType<typeof createDemoResources>;
  readonly onPick: (id: string) => (event: ThreeEvent<MouseEvent>) => void;
}) {
  return (
    <>
      {zones.map((zone, index) => (
        <group key={zone.id} position={[zone.bounds.center[0], 0, zone.bounds.center[2]]}>
          <mesh
            position={[0, -DEFAULT_TILE_THICKNESS / 2, 0]}
            geometry={res.tileGeometry}
            material={index % 2 === 0 ? res.tileMaterialA : res.tileMaterialB}
          />
          <mesh
            position={[0, 0.03, 0]}
            rotation-x={-Math.PI / 2}
            geometry={res.overlayGeometry}
            material={selectedId === zone.id ? res.overlaySelected : res.overlayIdle}
            onClick={onPick(zone.id)}
          />
        </group>
      ))}
    </>
  );
}

function DemoBoardContent({
  boardBounds,
  zones,
  entities,
  selectedId,
  onSelect,
  onDragSuppressedClick,
}: DemoBoardGeometryProps) {
  const camera = useBoardCamera();
  const res = useMemo(() => createDemoResources(), []);
  useEffect(() => {
    return () => {
      disposeDemoResources(res);
    };
  }, [res]);

  const onPick = (id: string) => (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (camera.shouldSuppressClick()) {
      onDragSuppressedClick();
      return;
    }
    onSelect(id);
  };

  return (
    <>
      <CameraController boardBounds={boardBounds} />
      <hemisphereLight args={["#fff1dc", "#4b556b", 1.4]} />
      <directionalLight position={[-8, 16, 10]} intensity={1.8} color="#ffe4b5" />
      <DemoBoardZones zones={zones} selectedId={selectedId} res={res} onPick={onPick} />
      {entities.map((entity) => (
        <mesh
          key={entity.id}
          position={[entity.position[0], 0.6, entity.position[2]]}
          geometry={res.pawnGeometry}
          onClick={onPick(entity.id)}
        >
          <meshStandardMaterial color={entity.color} />
        </mesh>
      ))}
    </>
  );
}

interface TestHudProps {
  readonly preset: BoardPreset;
  readonly onPresetChange: (preset: BoardPreset) => void;
  readonly zones: readonly DemoTileZone[];
  readonly entities: readonly DemoEntity[];
  readonly selectedId: string | null;
  readonly suppressedClicks: number;
}

function HudCameraControls() {
  const camera = useBoardCamera();
  const actions: readonly (readonly [string, () => void])[] = [
    [
      "Fit Board (F)",
      () => {
        camera.fitBoard();
      },
    ],
    [
      "Reset (R)",
      () => {
        camera.resetCamera();
      },
    ],
    [
      "Girar -45° (Q)",
      () => {
        camera.rotateStep("ccw");
      },
    ],
    [
      "Girar +45° (E)",
      () => {
        camera.rotateStep("cw");
      },
    ],
  ];
  return (
    <div className={styles.row}>
      {actions.map(([label, handler]) => (
        <button key={label} type="button" className={styles.button} onClick={handler}>
          {label}
        </button>
      ))}
    </div>
  );
}

function HudActionButtons({
  entities,
  zones,
}: {
  readonly entities: readonly DemoEntity[];
  readonly zones: readonly DemoTileZone[];
}) {
  const camera = useBoardCamera();
  const firstZone = zones[0];
  return (
    <>
      <HudCameraControls />
      <div className={styles.row}>
        {entities.map((entity) => (
          <button
            key={entity.id}
            type="button"
            className={styles.button}
            onClick={() => {
              camera.focusEntity(entity.position);
            }}
          >
            Focar {entity.label}
          </button>
        ))}
        {firstZone !== undefined && (
          <button
            type="button"
            className={styles.button}
            onClick={() => {
              camera.focusZone(firstZone.bounds);
            }}
          >
            Focar Zona 0
          </button>
        )}
      </div>
    </>
  );
}

function CameraTestHud({
  preset,
  onPresetChange,
  zones,
  entities,
  selectedId,
  suppressedClicks,
}: TestHudProps) {
  const { pose, dragging, animating } = useBoardCamera();

  return (
    <aside className={styles.hud} data-camera-ignore="true">
      <h2 className={styles.title}>Camera Controller Sandbox</h2>
      <div className={styles.row}>
        {BOARD_PRESETS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`${styles.button} ${preset.key === item.key ? styles.buttonActive : ""}`}
            onClick={() => {
              onPresetChange(item);
            }}
          >
            Mapa {item.label}
          </button>
        ))}
      </div>
      <HudActionButtons entities={entities} zones={zones} />
      <p className={styles.telemetry}>
        Alvo: ({pose.target[0].toFixed(2)}, {pose.target[2].toFixed(2)}) | Zoom:{" "}
        {pose.zoom.toFixed(1)}
        <br />
        Polar: {((pose.polarAngle * 180) / Math.PI).toFixed(1)}° | Azimute:{" "}
        {((pose.azimuthAngle * 180) / Math.PI).toFixed(1)}°
        <br />
        Seleção: {selectedId ?? "nenhuma"} | Drag bloqueado: {suppressedClicks}
        <br />
        Estado: {dragging ? "arrastando" : animating ? "animando" : "parado"}
      </p>
      <p className={styles.hint}>
        Arrastar esquerdo: pan · Direito ou Shift+arrastar: rotacionar · Scroll/pinça: zoom
      </p>
    </aside>
  );
}

/**
 * Independent test scene using simple geometries to validate CameraController,
 * CameraProvider, HUD isolation, and click-vs-drag separation.
 */
export function CameraTestScene() {
  const [preset, setPreset] = useState<BoardPreset>(BOARD_PRESETS[2]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [suppressedClicks, setSuppressedClicks] = useState(0);

  const boardBounds = useMemo(
    () => createBoardBoundsFromGrid(preset.columns, preset.rows),
    [preset.columns, preset.rows],
  );
  const zones = useMemo(
    () => buildDemoZones(preset.columns, preset.rows),
    [preset.columns, preset.rows],
  );
  const entities = useMemo(() => buildDemoEntities(zones), [zones]);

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
              onDragSuppressedClick={() => {
                setSuppressedClicks((count) => count + 1);
              }}
            />
          </Canvas>
        </div>
      </div>
    </CameraProvider>
  );
}

export default CameraTestScene;
