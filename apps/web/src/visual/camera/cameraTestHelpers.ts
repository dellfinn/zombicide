import * as THREE from "three";
import {
  DEFAULT_TILE_SIZE,
  DEFAULT_TILE_THICKNESS,
  type WorldVec3,
  type ZoneWorldBounds,
} from "./types";

export type PresetKey = "1x2" | "2x2" | "3x3";

export interface BoardPreset {
  readonly key: PresetKey;
  readonly label: string;
  readonly columns: number;
  readonly rows: number;
}

export const BOARD_PRESETS: readonly BoardPreset[] = [
  { key: "1x2", label: "1×2", columns: 1, rows: 2 },
  { key: "2x2", label: "2×2", columns: 2, rows: 2 },
  { key: "3x3", label: "3×3", columns: 3, rows: 3 },
];

export interface DemoTileZone {
  readonly id: string;
  readonly bounds: ZoneWorldBounds;
}

export interface DemoEntity {
  readonly id: string;
  readonly label: string;
  readonly position: WorldVec3;
  readonly color: string;
}

export function buildDemoZones(columns: number, rows: number): readonly DemoTileZone[] {
  const zones: DemoTileZone[] = [];
  const offsetX = ((columns - 1) * DEFAULT_TILE_SIZE) / 2;
  const offsetZ = ((rows - 1) * DEFAULT_TILE_SIZE) / 2;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = col * DEFAULT_TILE_SIZE - offsetX;
      const z = row * DEFAULT_TILE_SIZE - offsetZ;
      const id = `zone-${row}-${col}`;
      zones.push({
        id,
        bounds: {
          zoneId: id,
          tileId: `tile-${row}-${col}`,
          center: [x, 0, z],
          width: DEFAULT_TILE_SIZE,
          depth: DEFAULT_TILE_SIZE,
        },
      });
    }
  }
  return zones;
}

export function buildDemoEntities(zones: readonly DemoTileZone[]): readonly DemoEntity[] {
  const first = zones[0]?.bounds.center ?? [0, 0, 0];
  const last = zones.at(-1)?.bounds.center ?? [0, 0, 0];
  return [
    {
      id: "hero-aldren",
      label: "Aldren",
      position: [first[0] - 0.8, 0, first[2] + 0.6],
      color: "#e5b24c",
    },
    {
      id: "hero-liria",
      label: "Líria",
      position: [last[0] + 0.8, 0, last[2] - 0.6],
      color: "#34b5a0",
    },
  ];
}

export function createDemoResources() {
  return {
    tileGeometry: new THREE.BoxGeometry(
      DEFAULT_TILE_SIZE - 0.12,
      DEFAULT_TILE_THICKNESS,
      DEFAULT_TILE_SIZE - 0.12,
    ),
    overlayGeometry: new THREE.PlaneGeometry(DEFAULT_TILE_SIZE - 0.28, DEFAULT_TILE_SIZE - 0.28),
    pawnGeometry: new THREE.CylinderGeometry(0.42, 0.56, 1.2, 12),
    tileMaterialA: new THREE.MeshStandardMaterial({ color: "#4c443c" }),
    tileMaterialB: new THREE.MeshStandardMaterial({ color: "#3f3832" }),
    overlayIdle: new THREE.MeshBasicMaterial({
      color: "#d4a65a",
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
    }),
    overlaySelected: new THREE.MeshBasicMaterial({
      color: "#f2c76e",
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  };
}

export function disposeDemoResources(res: ReturnType<typeof createDemoResources>): void {
  res.tileGeometry.dispose();
  res.overlayGeometry.dispose();
  res.pawnGeometry.dispose();
  res.tileMaterialA.dispose();
  res.tileMaterialB.dispose();
  res.overlayIdle.dispose();
  res.overlaySelected.dispose();
}
