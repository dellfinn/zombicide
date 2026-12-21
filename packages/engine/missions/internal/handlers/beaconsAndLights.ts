/* oxlint-disable max-lines-per-function -- Handler de acionamento de farol e controle de luzes */
import { getZone } from "../../../navigation/index.ts";
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionEvent,
  MissionState,
} from "../../types.ts";

export function handleLightBeacon(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "LIGHT_BEACON" }>,
): MissionCommandResult {
  if (!Object.hasOwn(state.survivors, command.survivorId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido ou derrotado.`,
      events: [],
    };
  }
  const survivor = state.survivors[command.survivorId];
  if (!survivor.alive) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_SURVIVOR",
      errorMessage: `Sobrevivente "${command.survivorId}" inválido ou derrotado.`,
      events: [],
    };
  }
  if (!getZone(definition.graph, command.zoneId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_ZONE",
      errorMessage: `Zona "${command.zoneId}" não existe.`,
      events: [],
    };
  }
  if (survivor.zoneId !== command.zoneId) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente "${survivor.id}" precisa estar em "${command.zoneId}" para acender o farol.`,
      events: [],
    };
  }
  const nextBeacons = state.activeBeaconZones.includes(command.zoneId)
    ? state.activeBeaconZones
    : [...state.activeBeaconZones, command.zoneId];
  const nextLit = state.litZones.includes(command.zoneId)
    ? state.litZones
    : [...state.litZones, command.zoneId];

  return {
    ok: true,
    state: {
      ...state,
      activeBeaconZones: nextBeacons,
      litZones: nextLit,
    },
    events: [
      {
        type: "BEACON_LIT",
        zoneId: command.zoneId,
        survivorId: survivor.id,
      },
    ],
  };
}

export function handleExtinguishLight(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "EXTINGUISH_LIGHT" }>,
): MissionCommandResult {
  if (!getZone(definition.graph, command.zoneId)) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_ZONE",
      errorMessage: `Zona "${command.zoneId}" não existe.`,
      events: [],
    };
  }
  const hadLight = state.litZones.includes(command.zoneId);
  const nextPressure = hadLight ? state.pressureLevel + 1 : state.pressureLevel;
  const events: MissionEvent[] = hadLight
    ? [
        {
          type: "LIGHT_EXTINGUISHED",
          zoneId: command.zoneId,
          pressureLevel: nextPressure,
        },
      ]
    : [];

  return {
    ok: true,
    state: {
      ...state,
      litZones: state.litZones.filter((z) => z !== command.zoneId),
      activeBeaconZones: state.activeBeaconZones.filter((z) => z !== command.zoneId),
      beaconHoldRounds: state.activeBeaconZones.includes(command.zoneId)
        ? 0
        : state.beaconHoldRounds,
      pressureLevel: nextPressure,
    },
    events,
  };
}

export function handleEndRound(
  definition: MissionDefinition,
  state: MissionState,
): MissionCommandResult {
  let nextHold = state.beaconHoldRounds;
  if (definition.objective.kind === "hold_beacons") {
    const bothLit = definition.objective.beaconZoneIds.every((id) =>
      state.activeBeaconZones.includes(id),
    );
    nextHold = bothLit ? state.beaconHoldRounds + 1 : 0;
  }

  return {
    ok: true,
    state: {
      ...state,
      round: state.round + 1,
      beaconHoldRounds: nextHold,
    },
    events: [
      {
        type: "ROUND_FINISHED",
        round: state.round,
        beaconHoldRounds: nextHold,
      },
    ],
  };
}
