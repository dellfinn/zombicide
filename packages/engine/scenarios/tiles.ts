/* oxlint-disable max-lines, max-lines-per-function -- Catálogo estático das peças modulares oficiais 1V–9R de Black Plague */
import type {
  CardinalEdge,
  TileDefinition,
  TileEdgeConnector,
  TileInternalConnection,
  TileInternalZone,
} from "../board/types.ts";
import type { ZoneCategory } from "../navigation/types.ts";

export type LocalZoneId = "nw" | "n" | "ne" | "w" | "c" | "e" | "sw" | "s" | "se";
type InternalLinkKind = "open" | "door" | "wall";

interface InternalLinkSpec {
  readonly kind: InternalLinkKind;
  readonly doorLocalId?: string;
}

interface Grid3x3TileBlueprint {
  readonly face: string;
  readonly categories: Readonly<Record<LocalZoneId, ZoneCategory>>;
  /**
   * 12 conexões internas da grade 3×3:
   * - 6 horizontais (Oeste → Leste): nwToN, nToNe, wToC, cToE, swToS, sToSe
   * - 6 verticais (Norte → Sul):     nwToW, wToSw, nToC, cToS, neToE, eToSe
   */
  readonly links: {
    readonly nwToN: InternalLinkSpec;
    readonly nToNe: InternalLinkSpec;
    readonly wToC: InternalLinkSpec;
    readonly cToE: InternalLinkSpec;
    readonly swToS: InternalLinkSpec;
    readonly sToSe: InternalLinkSpec;
    readonly nwToW: InternalLinkSpec;
    readonly wToSw: InternalLinkSpec;
    readonly nToC: InternalLinkSpec;
    readonly cToS: InternalLinkSpec;
    readonly neToE: InternalLinkSpec;
    readonly eToSe: InternalLinkSpec;
  };
  /**
   * 12 conectores de borda (3 slots por aresta, sentido horário):
   * - north: [slot0=nw, slot1=n, slot2=ne]
   * - east:  [slot0=ne, slot1=e, slot2=se]
   * - south: [slot0=se, slot1=s, slot2=sw]
   * - west:  [slot0=sw, slot1=w, slot2=nw]
   */
  readonly edges: Readonly<
    Record<CardinalEdge, readonly ["open" | "wall", "open" | "wall", "open" | "wall"]>
  >;
}

const OPEN: InternalLinkSpec = { kind: "open" };
const WALL: InternalLinkSpec = { kind: "wall" };
const door = (doorLocalId: string): InternalLinkSpec => ({ kind: "door", doorLocalId });

const EDGE_SLOT_ZONES: Readonly<
  Record<CardinalEdge, readonly [LocalZoneId, LocalZoneId, LocalZoneId]>
> = {
  north: ["nw", "n", "ne"],
  east: ["ne", "e", "se"],
  south: ["se", "s", "sw"],
  west: ["sw", "w", "nw"],
};

function makeInternalConnection(
  localId: string,
  fromLocalZoneId: LocalZoneId,
  toLocalZoneId: LocalZoneId,
  direction: "east" | "south",
  spec: InternalLinkSpec,
): TileInternalConnection {
  if (spec.kind === "open") {
    return {
      localId,
      fromLocalZoneId,
      toLocalZoneId,
      kind: "open",
      passage: "open",
      visibility: "clear",
      direction,
    };
  }
  if (spec.kind === "door") {
    return {
      localId,
      fromLocalZoneId,
      toLocalZoneId,
      kind: "door",
      passage: "blocked",
      visibility: "blocked",
      doorLocalId: spec.doorLocalId ?? `door-${localId}`,
      doorInitialState: "closed",
      direction,
    };
  }
  return {
    localId,
    fromLocalZoneId,
    toLocalZoneId,
    kind: "wall",
    passage: "blocked",
    visibility: "blocked",
    direction,
  };
}

function buildGrid3x3Tile(blueprint: Grid3x3TileBlueprint): TileDefinition {
  const zones: readonly TileInternalZone[] = [
    { localId: "nw", category: blueprint.categories.nw, x: 0, y: 0 },
    { localId: "n", category: blueprint.categories.n, x: 1, y: 0 },
    { localId: "ne", category: blueprint.categories.ne, x: 2, y: 0 },
    { localId: "w", category: blueprint.categories.w, x: 0, y: 1 },
    { localId: "c", category: blueprint.categories.c, x: 1, y: 1 },
    { localId: "e", category: blueprint.categories.e, x: 2, y: 1 },
    { localId: "sw", category: blueprint.categories.sw, x: 0, y: 2 },
    { localId: "s", category: blueprint.categories.s, x: 1, y: 2 },
    { localId: "se", category: blueprint.categories.se, x: 2, y: 2 },
  ];

  const L = blueprint.links;
  const connections: readonly TileInternalConnection[] = [
    makeInternalConnection("nw-n", "nw", "n", "east", L.nwToN),
    makeInternalConnection("n-ne", "n", "ne", "east", L.nToNe),
    makeInternalConnection("w-c", "w", "c", "east", L.wToC),
    makeInternalConnection("c-e", "c", "e", "east", L.cToE),
    makeInternalConnection("sw-s", "sw", "s", "east", L.swToS),
    makeInternalConnection("s-se", "s", "se", "east", L.sToSe),
    makeInternalConnection("nw-w", "nw", "w", "south", L.nwToW),
    makeInternalConnection("w-sw", "w", "sw", "south", L.wToSw),
    makeInternalConnection("n-c", "n", "c", "south", L.nToC),
    makeInternalConnection("c-s", "c", "s", "south", L.cToS),
    makeInternalConnection("ne-e", "ne", "e", "south", L.neToE),
    makeInternalConnection("e-se", "e", "se", "south", L.eToSe),
  ];

  const edgeConnectors: TileEdgeConnector[] = [];
  const cardinals: readonly CardinalEdge[] = ["north", "east", "south", "west"];

  for (const edge of cardinals) {
    const [z0, z1, z2] = EDGE_SLOT_ZONES[edge];
    const [p0, p1, p2] = blueprint.edges[edge];
    const slotPairs: readonly (readonly [0 | 1 | 2, LocalZoneId, "open" | "wall"])[] = [
      [0, z0, p0],
      [1, z1, p1],
      [2, z2, p2],
    ];
    for (const [slot, localZoneId, kind] of slotPairs) {
      edgeConnectors.push({
        localZoneId,
        edge,
        slot,
        kind,
        passage: kind === "open" ? "open" : "blocked",
        visibility: kind === "open" ? "clear" : "blocked",
      });
    }
  }

  return {
    id: `tile-${blueprint.face}`,
    face: blueprint.face,
    gridSize: 3,
    zones,
    connections,
    edgeConnectors,
  };
}

/**
 * Topologia oficial 3×3 fiel às 18 faces de Zombicide: Black Plague (`references/map/tiles/BP-tile-*.webp`).
 */
const BLUEPRINTS: readonly Grid3x3TileBlueprint[] = [
  {
    face: "1R",
    categories: {
      nw: "street",
      n: "street",
      ne: "building",
      w: "building",
      c: "street",
      e: "building",
      sw: "building",
      s: "street",
      se: "street",
    },
    links: {
      nwToN: OPEN,
      nToNe: WALL,
      wToC: door("d1"),
      cToE: door("d2"),
      swToS: WALL,
      sToSe: OPEN,
      nwToW: WALL,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: OPEN,
      neToE: OPEN,
      eToSe: WALL,
    },
    edges: {
      north: ["open", "open", "wall"],
      east: ["wall", "wall", "open"],
      south: ["open", "open", "wall"],
      west: ["wall", "wall", "open"],
    },
  },
  {
    face: "1V",
    categories: {
      nw: "street",
      n: "building",
      ne: "building",
      w: "street",
      c: "building",
      e: "building",
      sw: "street",
      s: "building",
      se: "building",
    },
    links: {
      nwToN: door("d1"),
      nToNe: OPEN,
      wToC: door("d2"),
      cToE: OPEN,
      swToS: WALL,
      sToSe: OPEN,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: OPEN,
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["open", "wall", "wall"],
      east: ["wall", "wall", "wall"],
      south: ["wall", "wall", "open"],
      west: ["open", "open", "open"],
    },
  },
  {
    face: "2R",
    categories: {
      nw: "street",
      n: "street",
      ne: "building",
      w: "building",
      c: "street",
      e: "building",
      sw: "building",
      s: "street",
      se: "street",
    },
    links: {
      nwToN: OPEN,
      nToNe: WALL,
      wToC: door("d1"),
      cToE: door("d2"),
      swToS: WALL,
      sToSe: OPEN,
      nwToW: WALL,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: OPEN,
      neToE: OPEN,
      eToSe: WALL,
    },
    edges: {
      north: ["open", "open", "wall"],
      east: ["wall", "wall", "open"],
      south: ["open", "open", "wall"],
      west: ["wall", "wall", "open"],
    },
  },
  {
    face: "2V",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "building",
      c: "street",
      e: "building",
      sw: "building",
      s: "building",
      se: "building",
    },
    links: {
      nwToN: WALL,
      nToNe: WALL,
      wToC: door("d1"),
      cToE: door("d2"),
      swToS: OPEN,
      sToSe: OPEN,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: WALL,
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "wall", "wall"],
      south: ["wall", "wall", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "3R",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "building",
      c: "street",
      e: "building",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: WALL,
      nToNe: WALL,
      wToC: door("d1"),
      cToE: door("d2"),
      swToS: WALL,
      sToSe: WALL,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: OPEN,
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "wall", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "3V",
    categories: {
      nw: "building",
      n: "street",
      ne: "street",
      w: "building",
      c: "street",
      e: "building",
      sw: "street",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: WALL,
      nToNe: OPEN,
      wToC: door("d1"),
      cToE: door("d2"),
      swToS: OPEN,
      sToSe: WALL,
      nwToW: OPEN,
      wToSw: WALL,
      nToC: OPEN,
      cToS: OPEN,
      neToE: WALL,
      eToSe: OPEN,
    },
    edges: {
      north: ["wall", "open", "open"],
      east: ["open", "wall", "wall"],
      south: ["wall", "open", "open"],
      west: ["open", "wall", "wall"],
    },
  },
  {
    face: "4R",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "building",
      c: "street",
      e: "building",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: door("d1"),
      nToNe: WALL,
      wToC: door("d2"),
      cToE: door("d3"),
      swToS: WALL,
      sToSe: WALL,
      nwToW: WALL,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: OPEN,
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "wall", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "4V",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: door("d1"),
      nToNe: door("d2"),
      wToC: OPEN,
      cToE: OPEN,
      swToS: door("d3"),
      sToSe: door("d4"),
      nwToW: WALL,
      wToSw: WALL,
      nToC: OPEN,
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "open", "wall"],
      south: ["open", "open", "open"],
      west: ["wall", "open", "wall"],
    },
  },
  {
    face: "5R",
    categories: {
      nw: "building",
      n: "building",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: OPEN,
      cToE: OPEN,
      swToS: door("d2"),
      sToSe: door("d3"),
      nwToW: WALL,
      wToSw: WALL,
      nToC: door("d1"),
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["wall", "wall", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "open", "wall"],
    },
  },
  {
    face: "5V",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "building",
      c: "building",
      e: "building",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: WALL,
      nToNe: WALL,
      wToC: OPEN,
      cToE: OPEN,
      swToS: WALL,
      sToSe: WALL,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: door("d1"),
      cToS: door("d2"),
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "wall", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "6R",
    categories: {
      nw: "street",
      n: "street",
      ne: "street",
      w: "street",
      c: "building",
      e: "street",
      sw: "street",
      s: "street",
      se: "street",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: door("d1"),
      cToE: WALL,
      swToS: OPEN,
      sToSe: OPEN,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: WALL,
      cToS: WALL,
      neToE: OPEN,
      eToSe: OPEN,
    },
    edges: {
      north: ["open", "open", "open"],
      east: ["open", "open", "open"],
      south: ["open", "open", "open"],
      west: ["open", "open", "open"],
    },
  },
  {
    face: "6V",
    categories: {
      nw: "street",
      n: "building",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "building",
      s: "building",
      se: "street",
    },
    links: {
      nwToN: WALL,
      nToNe: OPEN,
      wToC: OPEN,
      cToE: OPEN,
      swToS: OPEN,
      sToSe: WALL,
      nwToW: OPEN,
      wToSw: WALL,
      nToC: door("d1"),
      cToS: door("d2"),
      neToE: WALL,
      eToSe: OPEN,
    },
    edges: {
      north: ["open", "wall", "wall"],
      east: ["wall", "open", "open"],
      south: ["open", "wall", "wall"],
      west: ["wall", "open", "open"],
    },
  },
  {
    face: "7R",
    categories: {
      nw: "building",
      n: "building",
      ne: "building",
      w: "building",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: door("d1"),
      cToE: OPEN,
      swToS: WALL,
      sToSe: door("d2"),
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: WALL,
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["wall", "wall", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "7V",
    categories: {
      nw: "building",
      n: "street",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: door("d1"),
      nToNe: door("d2"),
      wToC: OPEN,
      cToE: OPEN,
      swToS: door("d3"),
      sToSe: door("d4"),
      nwToW: WALL,
      wToSw: WALL,
      nToC: OPEN,
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["wall", "open", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "open", "wall"],
    },
  },
  {
    face: "8R",
    categories: {
      nw: "building",
      n: "building",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: OPEN,
      cToE: OPEN,
      swToS: door("d2"),
      sToSe: door("d3"),
      nwToW: WALL,
      wToSw: WALL,
      nToC: door("d1"),
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["wall", "wall", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "open", "wall"],
    },
  },
  {
    face: "8V",
    categories: {
      nw: "building",
      n: "building",
      ne: "building",
      w: "building",
      c: "building",
      e: "street",
      sw: "building",
      s: "building",
      se: "building",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: OPEN,
      cToE: door("d1"),
      swToS: OPEN,
      sToSe: OPEN,
      nwToW: WALL,
      wToSw: OPEN,
      nToC: OPEN,
      cToS: WALL,
      neToE: WALL,
      eToSe: door("d2"),
    },
    edges: {
      north: ["wall", "wall", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "wall", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "9R",
    categories: {
      nw: "building",
      n: "building",
      ne: "building",
      w: "building",
      c: "street",
      e: "street",
      sw: "building",
      s: "street",
      se: "building",
    },
    links: {
      nwToN: OPEN,
      nToNe: OPEN,
      wToC: WALL,
      cToE: OPEN,
      swToS: WALL,
      sToSe: door("d2"),
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: door("d1"),
      cToS: OPEN,
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["open", "wall", "open"],
      east: ["wall", "open", "wall"],
      south: ["wall", "open", "wall"],
      west: ["wall", "wall", "wall"],
    },
  },
  {
    face: "9V",
    categories: {
      nw: "street",
      n: "building",
      ne: "building",
      w: "street",
      c: "street",
      e: "street",
      sw: "street",
      s: "building",
      se: "building",
    },
    links: {
      nwToN: WALL,
      nToNe: OPEN,
      wToC: OPEN,
      cToE: OPEN,
      swToS: WALL,
      sToSe: OPEN,
      nwToW: OPEN,
      wToSw: OPEN,
      nToC: door("d1"),
      cToS: door("d2"),
      neToE: WALL,
      eToSe: WALL,
    },
    edges: {
      north: ["open", "wall", "wall"],
      east: ["wall", "open", "wall"],
      south: ["wall", "wall", "open"],
      west: ["open", "open", "open"],
    },
  },
];

const tileRecord: Record<string, TileDefinition> = {};
for (const bp of BLUEPRINTS) {
  const def = buildGrid3x3Tile(bp);
  tileRecord[def.id] = def;
}

/**
 * Catálogo imutável de definições modulares 3×3 das 18 faces oficiais (1R–9V) utilizadas nos cenários 0–10.
 */
export const TILE_DEFINITIONS: Readonly<Record<string, TileDefinition>> = tileRecord;
