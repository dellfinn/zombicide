import { domainZoneToWorldBounds } from "../coordinates";
import type {
  BoardGridSpec,
  BoardViewModel,
  LineOfSightResult,
  PathResult,
  ZoneId,
  ZoneWorldBounds,
} from "../types";

export interface NavigationDevFixture {
  readonly gridSpec: BoardGridSpec;
  readonly zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>>;
  readonly boardView: BoardViewModel;
  readonly pathPreview: PathResult;
  readonly lineOfSightClear: LineOfSightResult;
  readonly lineOfSightBlocked: LineOfSightResult;
  readonly movementCosts: Readonly<Record<ZoneId, number>>;
  readonly rangeZoneIds: readonly ZoneId[];
}

const FIXTURE_ZONES: BoardViewModel["zones"] = [
  {
    zoneId: "z-street",
    tileId: "t-1",
    category: "street",
    selected: true,
    isAccessibleDestination: false,
    isLit: true,
    isBeaconActive: false,
    entityIds: ["surv-1"],
    enemyIds: [],
    totalMiniatures: 1,
    isCrowded: false,
    crowdBadge: null,
    doors: [],
  },
  {
    zoneId: "z-hall",
    tileId: "t-2",
    category: "building",
    selected: false,
    isAccessibleDestination: true,
    isLit: true,
    isBeaconActive: false,
    entityIds: [],
    enemyIds: ["zom-1", "zom-2"],
    totalMiniatures: 2,
    isCrowded: true,
    crowdBadge: "2 peças",
    doors: [{ doorId: "door-vault", state: "closed", connectsZoneId: "z-vault" }],
  },
  {
    zoneId: "z-vault",
    tileId: "t-3",
    category: "vault",
    selected: false,
    isAccessibleDestination: false,
    isLit: false,
    isBeaconActive: true,
    entityIds: [],
    enemyIds: [],
    totalMiniatures: 0,
    isCrowded: false,
    crowdBadge: null,
    doors: [{ doorId: "door-vault", state: "closed", connectsZoneId: "z-hall" }],
  },
];

export function createNavigationDevFixture(): NavigationDevFixture {
  const gridSpec: BoardGridSpec = { cols: 3, rows: 1, tileSize: 5, tileThickness: 0.16 };
  const zoneBounds: Readonly<Record<ZoneId, ZoneWorldBounds>> = {
    "z-street": domainZoneToWorldBounds(
      { zoneId: "z-street", tileId: "t-1", col: 0, row: 0 },
      gridSpec,
      0,
    ),
    "z-hall": domainZoneToWorldBounds(
      { zoneId: "z-hall", tileId: "t-2", col: 1, row: 0 },
      gridSpec,
      0,
    ),
    "z-vault": domainZoneToWorldBounds(
      { zoneId: "z-vault", tileId: "t-3", col: 2, row: 0 },
      gridSpec,
      0,
    ),
  };

  return {
    gridSpec,
    zoneBounds,
    boardView: {
      zones: FIXTURE_ZONES,
      selectedZone: FIXTURE_ZONES[0],
      accessibleDestinationIds: ["z-hall"],
      totalMiniaturesOnBoard: 3,
    },
    pathPreview: { reachable: true, path: ["z-street", "z-hall"], distance: 1, totalCost: 1 },
    lineOfSightClear: { visible: true, path: ["z-street", "z-hall"], distance: 1 },
    lineOfSightBlocked: {
      visible: false,
      path: ["z-street", "z-hall"],
      distance: 1,
      blockedBy: {
        zoneId: "z-hall",
        connectionId: "conn-hall-vault",
        reason: "Porta fechada bloqueia linha de visão.",
      },
    },
    movementCosts: { "z-hall": 1 },
    rangeZoneIds: ["z-street", "z-hall"],
  };
}
