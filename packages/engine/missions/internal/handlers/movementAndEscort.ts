/* oxlint-disable max-lines-per-function -- Handlers de movimento de sobrevivente, carroça e fuga pela Exit Zone */
import { getConnection } from "../../../navigation/index.ts";
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionState,
} from "../../types.ts";
import { getExitZoneForMission } from "../state.ts";

export function handleMoveSurvivor(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "MOVE_SURVIVOR" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const conn = getConnection(definition.graph, survivor.zoneId, command.toZoneId);
  const isOpenedDoor =
    conn?.doorId !== undefined && (state.openedDoorIds ?? []).includes(conn.doorId);
  if (!conn || (conn.passage !== "open" && !isOpenedDoor)) {
    return {
      ok: false,
      state,
      errorCode: "NO_OPEN_PATH",
      errorMessage: `Sem passagem aberta de "${survivor.zoneId}" para "${command.toZoneId}".`,
      events: [],
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          zoneId: command.toZoneId,
        },
      },
    },
    events: [],
  };
}

export function handleMoveCart(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "MOVE_CART" }>,
): MissionCommandResult {
  if (
    definition.objective.kind !== "escort_cart" ||
    state.cartZoneId === undefined ||
    state.cartZoneId === ""
  ) {
    return {
      ok: false,
      state,
      errorCode: "CART_NOT_CONFIGURED",
      errorMessage: "Esta missão não possui carroça para escolta.",
      events: [],
    };
  }
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  if (survivor.zoneId !== state.cartZoneId) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente precisa estar na zona da carroça ("${state.cartZoneId}").`,
      events: [],
    };
  }
  const conn = getConnection(definition.graph, state.cartZoneId, command.toZoneId);
  if (!conn || conn.passage !== "open") {
    return {
      ok: false,
      state,
      errorCode: "NO_OPEN_PATH",
      errorMessage: `Sem passagem aberta para a carroça de "${state.cartZoneId}" até "${command.toZoneId}".`,
      events: [],
    };
  }
  const fromZoneId = state.cartZoneId;
  return {
    ok: true,
    state: {
      ...state,
      cartZoneId: command.toZoneId,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          zoneId: command.toZoneId,
        },
      },
    },
    events: [
      {
        type: "CART_MOVED",
        fromZoneId,
        toZoneId: command.toZoneId,
        survivorId: survivor.id,
      },
    ],
  };
}

export function handleEscapeSurvivor(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "ESCAPE_SURVIVOR" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido.`,
      events: [],
    };
  }
  if (survivor.escaped === true) {
    return {
      ok: false,
      state,
      errorCode: "ALREADY_ESCAPED",
      errorMessage: `Sobrevivente "${survivor.id}" já escapou pela Exit Zone.`,
      events: [],
    };
  }
  const exitZoneId = getExitZoneForMission(definition);
  if (exitZoneId === null || exitZoneId === "") {
    return {
      ok: false,
      state,
      errorCode: "EXIT_NOT_CONFIGURED",
      errorMessage: "Esta missão não possui zona de saída para fuga.",
      events: [],
    };
  }
  if (survivor.zoneId !== exitZoneId) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente "${survivor.id}" precisa estar na Exit Zone ("${exitZoneId}") para escapar.`,
      events: [],
    };
  }
  const zombiesAtExit = state.zombieCountByZone?.[exitZoneId] ?? 0;
  if (zombiesAtExit > 0) {
    return {
      ok: false,
      state,
      errorCode: "ZOMBIES_IN_EXIT_ZONE",
      errorMessage: `Não é possível escapar pela Exit Zone "${exitZoneId}" enquanto houver Zumbis nela.`,
      events: [],
    };
  }

  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          escaped: true,
        },
      },
    },
    events: [
      {
        type: "SURVIVOR_ESCAPED",
        survivorId: survivor.id,
        exitZoneId,
      },
    ],
  };
}
