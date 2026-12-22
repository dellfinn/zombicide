import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { Canvas } from "@react-three/fiber";
import Portrait, { type PortraitVariant } from "../../Portrait";
import { createVigiliaWebGpuRenderer, resolveR3fCanvas } from "../renderer/webgpuRenderer";
import { SURVIVOR_MODEL_PRESETS } from "./constants";
import { GltfSurvivorModel } from "./GltfSurvivorModel";
import { createProceduralResourcePool } from "./proceduralAssets";
import type { SurvivorModelSpec } from "./types";
import { resolveSurvivorVisualFlags } from "./visualState";
import styles from "./characterPreview.module.css";

function createPreviewRenderer(defaultProps: { readonly canvas: HTMLCanvasElement | EventTarget }) {
  return createVigiliaWebGpuRenderer({
    canvas: resolveR3fCanvas(defaultProps.canvas),
    antialias: true,
    alpha: true,
    shadows: false,
  });
}

function buildPreviewFlags(variant: PortraitVariant, model: SurvivorModelSpec) {
  return resolveSurvivorVisualFlags(
    {
      entityId: variant,
      name: variant,
      controllerId: "preview",
      zoneId: "preview",
      playerColor: model.palette.accent,
      health: 3,
      maxHealth: 3,
      actionsRemaining: 3,
      isActiveTurn: false,
      isSelected: false,
    },
    model,
  );
}

function Showcase({
  variant,
  angle,
  equippedHandItemIds,
}: {
  readonly variant: PortraitVariant;
  readonly angle: number;
  readonly equippedHandItemIds?: readonly string[];
}) {
  const model = SURVIVOR_MODEL_PRESETS[variant] ?? SURVIVOR_MODEL_PRESETS.clovis;
  const pool = useMemo(() => createProceduralResourcePool(model.baseRadius), [model.baseRadius]);
  useEffect(
    () => () => {
      pool.dispose();
    },
    [pool],
  );
  const flags = useMemo(() => buildPreviewFlags(variant, model), [model, variant]);

  return (
    <>
      <hemisphereLight args={["#eee1cb", "#4d5262", 2.7]} />
      <directionalLight args={["#ffdcab", 3.0]} position={[3, 4, 3]} />
      <directionalLight args={["#a4c2e4", 1.65]} position={[-3, 2, -2]} />
      <group position={[0, -0.7, 0]} rotation={[0, angle, 0]}>
        <GltfSurvivorModel
          model={model}
          flags={flags}
          pool={pool}
          damageFlash={0}
          animationState="IDLE"
          equippedHandItemIds={equippedHandItemIds}
        />
      </group>
    </>
  );
}

class CanvasBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function PreviewControls({
  onRotateLeft,
  onRotateRight,
  onClose,
}: {
  readonly onRotateLeft: () => void;
  readonly onRotateRight: () => void;
  readonly onClose: () => void;
}) {
  return (
    <div className={styles.controls}>
      <button type="button" onClick={onRotateLeft} aria-label="Girar miniatura para a esquerda">
        ↶
      </button>
      <button type="button" onClick={onRotateRight} aria-label="Girar miniatura para a direita">
        ↷
      </button>
      <button type="button" onClick={onClose}>
        Fechar 3D
      </button>
    </div>
  );
}

function PreviewCanvasStage({
  variant,
  angle,
  equippedHandItemIds,
}: {
  readonly variant: PortraitVariant;
  readonly angle: number;
  readonly equippedHandItemIds?: readonly string[];
}) {
  const fallback = (
    <div className={styles.fallback}>
      <Portrait variant={variant} />
      <span>Visualização 3D indisponível neste dispositivo.</span>
    </div>
  );
  return (
    <div className={styles.stage}>
      <CanvasBoundary key={variant} fallback={fallback}>
        <Canvas
          orthographic
          camera={{ position: [0.13, 0.35, 4], zoom: 135, near: 0.1, far: 20 }}
          frameloop="demand"
          dpr={[1, 1.5]}
          gl={createPreviewRenderer}
          fallback={fallback}
        >
          <Showcase variant={variant} angle={angle} equippedHandItemIds={equippedHandItemIds} />
        </Canvas>
      </CanvasBoundary>
    </div>
  );
}

export default function CharacterPreview({
  variant,
  equippedHandItemIds,
}: {
  readonly variant: PortraitVariant;
  readonly equippedHandItemIds?: readonly string[];
}) {
  const [open, setOpen] = useState(false);
  const [angle, setAngle] = useState(-0.22);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Ver miniatura 3D
      </button>
    );
  }
  return (
    <section className={styles.gallery} aria-label="Miniatura do personagem em 3D">
      <PreviewCanvasStage
        variant={variant}
        angle={angle}
        equippedHandItemIds={equippedHandItemIds}
      />
      <PreviewControls
        onRotateLeft={() => {
          setAngle((a) => a + Math.PI / 6);
        }}
        onRotateRight={() => {
          setAngle((a) => a - Math.PI / 6);
        }}
        onClose={() => {
          setOpen(false);
          setAngle(-0.22);
        }}
      />
    </section>
  );
}
