import {
  DEFAULT_TILE_SIZE,
  type DiceTrayOverlayProps,
  type DoorState,
  type MissionObjective,
  type ObjectiveBeaconStatus,
  type ObjectiveMarkerVariant,
  type SpawnZoneVariant,
  type ZoneWorldBounds,
} from "./types";

/**
 * Grade 3x2 de zonas de exemplo alinhada ao Contrato Compartilhado 3D
 * (DEFAULT_TILE_SIZE = 5, origem no centro geométrico, topo em Y = 0).
 */
export const SAMPLE_ZONE_BOUNDS: Readonly<Record<string, ZoneWorldBounds>> = {
  "z-nw": {
    zoneId: "z-nw",
    tileId: "tile-1",
    center: [-DEFAULT_TILE_SIZE, 0, -DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "z-n": {
    zoneId: "z-n",
    tileId: "tile-2",
    center: [0, 0, -DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "z-ne": {
    zoneId: "z-ne",
    tileId: "tile-3",
    center: [DEFAULT_TILE_SIZE, 0, -DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "z-sw": {
    zoneId: "z-sw",
    tileId: "tile-4",
    center: [-DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "z-s": {
    zoneId: "z-s",
    tileId: "tile-5",
    center: [0, 0, DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
  "z-se": {
    zoneId: "z-se",
    tileId: "tile-6",
    center: [DEFAULT_TILE_SIZE, 0, DEFAULT_TILE_SIZE / 2],
    width: DEFAULT_TILE_SIZE,
    depth: DEFAULT_TILE_SIZE,
  },
};

export interface SampleDoorFixture {
  readonly doorId: string;
  readonly state: DoorState;
  readonly fromZoneId: keyof typeof SAMPLE_ZONE_BOUNDS;
  readonly toZoneId: keyof typeof SAMPLE_ZONE_BOUNDS;
}

export const SAMPLE_DOORS: readonly SampleDoorFixture[] = [
  { doorId: "door-closed-ew", state: "closed", fromZoneId: "z-nw", toZoneId: "z-n" },
  { doorId: "door-open-ns", state: "open", fromZoneId: "z-n", toZoneId: "z-s" },
  { doorId: "door-locked-ew", state: "locked", fromZoneId: "z-s", toZoneId: "z-se" },
];

export interface SampleBeaconFixture {
  readonly id: string;
  readonly zoneId: keyof typeof SAMPLE_ZONE_BOUNDS;
  readonly status: ObjectiveBeaconStatus;
  readonly variant: ObjectiveMarkerVariant;
  readonly label: string;
}

export const SAMPLE_BEACONS: readonly SampleBeaconFixture[] = [
  { id: "beacon-central", zoneId: "z-n", status: "lit", variant: "beacon", label: "Farol Central" },
  {
    id: "beacon-ruins",
    zoneId: "z-sw",
    status: "unlit",
    variant: "beacon",
    label: "Farol das Ruínas",
  },
  { id: "cart-supply", zoneId: "z-s", status: "lit", variant: "cart", label: "Carroça" },
  { id: "exit-gate", zoneId: "z-ne", status: "completed", variant: "exit", label: "Saída" },
];

export const SAMPLE_NOISE_BY_ZONE: Readonly<Record<string, number>> = {
  "z-n": 3,
  "z-s": 6,
  "z-sw": 1,
};

export interface SampleSpawnFixture {
  readonly id: string;
  readonly zoneId: keyof typeof SAMPLE_ZONE_BOUNDS;
  readonly active: boolean;
  readonly variant: SpawnZoneVariant;
}

export const SAMPLE_SPAWNS: readonly SampleSpawnFixture[] = [
  { id: "spawn-north", zoneId: "z-nw", active: true, variant: "standard" },
  { id: "spawn-necro", zoneId: "z-se", active: true, variant: "necromancer" },
  { id: "spawn-dormant", zoneId: "z-sw", active: false, variant: "breach" },
];

export const SAMPLE_MISSION_OBJECTIVE: MissionObjective = {
  kind: "beacon_and_exit",
  beaconZoneId: "z-n",
  exitZoneId: "z-ne",
};

export const SAMPLE_DICE_ROLL: Omit<DiceTrayOverlayProps, "onClose" | "onAnimationComplete"> = {
  rollId: "fixture-attack-01",
  title: "Espada Longa · Baldric",
  subtitle: "Contra Caminhante (Zona Norte)",
  rolls: [2, 4, 6, 1, 5],
  threshold: 4,
  hits: 3,
  sides: 6,
};
