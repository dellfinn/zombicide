import { useLayoutEffect, useMemo, useRef, type CSSProperties, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { useFrame, useThree, type ThreeElements } from "@react-three/fiber";
import * as THREE from "three";

const _pos = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const DEFAULT_Z_INDEX_RANGE: readonly [number, number] = [16777271, 0];

function projectToScreen(
  el: THREE.Object3D,
  camera: THREE.Camera,
  size: { width: number; height: number },
): [number, number] {
  _pos.setFromMatrixPosition(el.matrixWorld);
  _pos.project(camera);
  const halfW = size.width / 2;
  const halfH = size.height / 2;
  return [_pos.x * halfW + halfW, -(_pos.y * halfH) + halfH];
}

function isBehindCamera(el: THREE.Object3D, camera: THREE.Camera): boolean {
  _pos.setFromMatrixPosition(el.matrixWorld);
  _camPos.setFromMatrixPosition(camera.matrixWorld);
  _pos.sub(_camPos);
  camera.getWorldDirection(_camDir);
  return _pos.angleTo(_camDir) > Math.PI / 2;
}

function getCameraZoom(camera: THREE.Camera): number {
  return camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera
    ? camera.zoom
    : 1;
}

function computeZIndex(
  el: THREE.Object3D,
  camera: THREE.Camera,
  zIndexRange: readonly [number, number],
): number | undefined {
  if (camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera) {
    _pos.setFromMatrixPosition(el.matrixWorld);
    _camPos.setFromMatrixPosition(camera.matrixWorld);
    const dist = _pos.distanceTo(_camPos);
    const a = (zIndexRange[1] - zIndexRange[0]) / (camera.far - camera.near);
    const b = zIndexRange[1] - a * camera.far;
    return Math.round(a * dist + b);
  }
  return undefined;
}

export interface HtmlProps extends Omit<ThreeElements["group"], "children"> {
  readonly children?: ReactNode;
  readonly center?: boolean;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly zIndexRange?: readonly [number, number];
  readonly eps?: number;
}

function syncOverlayElement(
  el: HTMLDivElement,
  group: THREE.Group,
  camera: THREE.Camera,
  size: { width: number; height: number },
  zIndexRange: readonly [number, number],
  visibleRef: { current: boolean },
): [number, number] {
  const vec = projectToScreen(group, camera, size);
  const nextVisible = !isBehindCamera(group, camera);
  if (visibleRef.current !== nextVisible) {
    el.style.display = nextVisible ? "block" : "none";
    visibleRef.current = nextVisible;
  }
  const z = computeZIndex(group, camera, zIndexRange);
  if (z !== undefined) el.style.zIndex = `${z}`;
  el.style.transform = `translate3d(${vec[0]}px,${vec[1]}px,0)`;
  return vec;
}

interface OverlayRefs {
  readonly groupRef: { current: THREE.Group | null };
  readonly elRef: { current: HTMLDivElement | null };
  readonly rootRef: { current: Root | null };
  readonly oldPosRef: { current: [number, number] };
  readonly oldZoomRef: { current: number };
  readonly latestRef: {
    current: {
      camera: THREE.Camera;
      scene: THREE.Scene;
      size: { width: number; height: number };
      zIndexRange: readonly [number, number];
    };
  };
}

function mountOverlayHost(target: ParentNode, refs: OverlayRefs): () => void {
  const group = refs.groupRef.current;
  if (!group) {
    return () => {
      // no-op
    };
  }
  const el = document.createElement("div");
  refs.elRef.current = el;
  const currentRoot = createRoot(el);
  refs.rootRef.current = currentRoot;

  const latest = refs.latestRef.current;
  latest.scene.updateMatrixWorld();
  group.updateWorldMatrix(true, false);
  const vec = projectToScreen(group, latest.camera, latest.size);
  el.style.cssText = `position:absolute;top:0;left:0;transform:translate3d(${vec[0]}px,${vec[1]}px,0);transform-origin:0 0;`;
  const z = computeZIndex(group, latest.camera, latest.zIndexRange);
  if (z !== undefined) el.style.zIndex = `${z}`;

  target.append(el);
  refs.oldPosRef.current = vec;
  refs.oldZoomRef.current = getCameraZoom(latest.camera);

  return () => {
    refs.rootRef.current = null;
    refs.elRef.current = null;
    el.remove();
    queueMicrotask(() => {
      currentRoot.unmount();
    });
  };
}

/**
 * React-19-safe drop-in replacement for @react-three/drei's <Html>.
 */
export function Html({
  children,
  center = false,
  className,
  style,
  zIndexRange = DEFAULT_Z_INDEX_RANGE,
  eps = 0.001,
  ...groupProps
}: HtmlProps) {
  const gl = useThree((s) => s.gl);
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const size = useThree((s) => s.size);

  const groupRef = useRef<THREE.Group>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const rootRef = useRef<Root | null>(null);
  const oldPosRef = useRef<[number, number]>([Number.NaN, Number.NaN]);
  const oldZoomRef = useRef<number>(Number.NaN);
  const visibleRef = useRef<boolean>(true);
  const latestRef = useRef({ camera, scene, size, zIndexRange });

  useLayoutEffect(() => {
    latestRef.current = { camera, scene, size, zIndexRange };
  }, [camera, scene, size, zIndexRange]);

  const target = gl.domElement.parentNode;
  useLayoutEffect(() => {
    if (!target) {
      return () => {
        // no-op
      };
    }
    return mountOverlayHost(target, {
      groupRef,
      elRef,
      rootRef,
      oldPosRef,
      oldZoomRef,
      latestRef,
    });
  }, [target]);

  const innerStyle = useMemo<CSSProperties>(
    () => ({
      position: "absolute",
      transform: center ? "translate3d(-50%,-50%,0)" : "none",
      ...style,
    }),
    [center, style],
  );

  useLayoutEffect(() => {
    rootRef.current?.render(
      <div className={className} style={innerStyle}>
        {children}
      </div>,
    );
  });

  useFrame(() => {
    const group = groupRef.current;
    const el = elRef.current;
    if (!group || !el) return;
    camera.updateMatrixWorld();
    group.updateWorldMatrix(true, false);
    const vec = projectToScreen(group, camera, size);
    if (
      Math.abs(oldZoomRef.current - camera.zoom) > eps ||
      Math.abs(oldPosRef.current[0] - vec[0]) > eps ||
      Math.abs(oldPosRef.current[1] - vec[1]) > eps
    ) {
      oldPosRef.current = syncOverlayElement(el, group, camera, size, zIndexRange, visibleRef);
      oldZoomRef.current = camera.zoom;
    }
  });

  return <group {...groupProps} ref={groupRef} />;
}
