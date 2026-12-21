import {
  classifyDiceRolls,
  formatDiceTraySummary,
  getDeterministicSpinFace,
} from "./diceStateMapping";
import { getNoiseTokenVisualState, getSpawnZoneVisualState } from "./stateMappingTokens";
import type {
  BeaconVisualState,
  DiceRollClassification,
  DiceTraySummaryView,
  DoorState,
  DoorVisualState,
  MissionObjective,
  MissionObjectiveMarkerDescriptor,
  ObjectiveBeaconStatus,
  ObjectiveMarkerVariant,
} from "./types";

export {
  classifyDiceRolls,
  formatDiceTraySummary,
  getDeterministicSpinFace,
  getNoiseTokenVisualState,
  getSpawnZoneVisualState,
  type BeaconVisualState,
  type DiceRollClassification,
  type DiceTraySummaryView as DiceTraySummary,
  type DoorVisualState,
};

export function getDoorVisualState(state: DoorState): DoorVisualState {
  if (state === "open") {
    return {
      state,
      frameColor: "#5c4330",
      leafColor: "#7a583b",
      accentColor: "#7bc96f",
      emissiveColor: "#2d5c2a",
      emissiveIntensity: 0.25,
      leafOpenAngle: Math.PI * 0.42,
      symbol: "open_arch",
      symbolGlyph: "○",
      label: "Porta aberta",
      canRequestOpen: false,
    };
  }
  if (state === "locked") {
    return {
      state,
      frameColor: "#3a3438",
      leafColor: "#2d292d",
      accentColor: "#c94a4a",
      emissiveColor: "#6b1d1d",
      emissiveIntensity: 0.35,
      leafOpenAngle: 0,
      symbol: "locked_padlock",
      symbolGlyph: "✕",
      label: "Porta trancada",
      canRequestOpen: false,
    };
  }
  return {
    state: "closed",
    frameColor: "#4c3525",
    leafColor: "#69442b",
    accentColor: "#e0a94d",
    emissiveColor: "#6e4714",
    emissiveIntensity: 0.2,
    leafOpenAngle: 0,
    symbol: "closed_latch",
    symbolGlyph: "▪",
    label: "Porta fechada",
    canRequestOpen: true,
  };
}

function getCartBeaconVisualState(status: ObjectiveBeaconStatus): BeaconVisualState {
  const isCompleted = status === "completed";
  const isLit = status === "lit" || isCompleted;
  return {
    status,
    variant: "cart",
    baseColor: "#5d3e28",
    metalColor: isCompleted ? "#e0b85c" : "#4a4d52",
    flameColor: isCompleted ? "#ffe08a" : "#ff9f3f",
    emissiveColor: isCompleted ? "#b88628" : "#a85a1c",
    emissiveIntensity: isCompleted ? 0.55 : isLit ? 0.35 : 0.08,
    lightColor: isCompleted ? "#ffd87a" : "#ff9f43",
    lightIntensity: isLit ? 1.8 : 0,
    lightDistance: 3.4,
    hasFlame: isLit,
    pulseSpeed: isLit ? 1.8 : 0,
    symbol: "cart_wheel",
    label: isCompleted ? "Carroça entregue" : "Carroça de suprimentos",
  };
}

function getExitBeaconVisualState(status: ObjectiveBeaconStatus): BeaconVisualState {
  const isCompleted = status === "completed";
  const isActive = status === "lit" || isCompleted;
  return {
    status,
    variant: "exit",
    baseColor: "#4d4a46",
    metalColor: isActive ? "#d9b15f" : "#585c63",
    flameColor: isCompleted ? "#8ef0b2" : "#ffcf6e",
    emissiveColor: isCompleted ? "#2f8a52" : "#9c6c1f",
    emissiveIntensity: isCompleted ? 0.65 : isActive ? 0.4 : 0.05,
    lightColor: isCompleted ? "#9df2b8" : "#ffca6b",
    lightIntensity: isActive ? 2.1 : 0,
    lightDistance: 3.8,
    hasFlame: isActive,
    pulseSpeed: isActive ? 1.5 : 0,
    symbol: "exit_arch",
    label: isCompleted ? "Saída alcançada" : isActive ? "Saída liberada" : "Saída selada",
  };
}

const STANDARD_BEACON_STATES: Readonly<Record<ObjectiveBeaconStatus, BeaconVisualState>> = {
  lit: {
    status: "lit",
    variant: "beacon",
    baseColor: "#5a534c",
    metalColor: "#c99748",
    flameColor: "#ff9d3b",
    emissiveColor: "#e66c1a",
    emissiveIntensity: 0.95,
    lightColor: "#ff9e3d",
    lightIntensity: 2.8,
    lightDistance: 4.5,
    hasFlame: true,
    pulseSpeed: 2.4,
    symbol: "flame_lit",
    label: "Farol aceso",
  },
  completed: {
    status: "completed",
    variant: "beacon",
    baseColor: "#5c5548",
    metalColor: "#e8c46a",
    flameColor: "#fff0a8",
    emissiveColor: "#c99d36",
    emissiveIntensity: 0.7,
    lightColor: "#ffe08a",
    lightIntensity: 2.2,
    lightDistance: 4.2,
    hasFlame: true,
    pulseSpeed: 1.2,
    symbol: "crest_completed",
    label: "Objetivo concluído",
  },
  unlit: {
    status: "unlit",
    variant: "beacon",
    baseColor: "#464341",
    metalColor: "#3b3d42",
    flameColor: "#363230",
    emissiveColor: "#1f1c1b",
    emissiveIntensity: 0.05,
    lightColor: "#ff9e3d",
    lightIntensity: 0,
    lightDistance: 0,
    hasFlame: false,
    pulseSpeed: 0,
    symbol: "brazier_unlit",
    label: "Farol apagado",
  },
};

export function getBeaconVisualState(
  status: ObjectiveBeaconStatus,
  variant: ObjectiveMarkerVariant = "beacon",
): BeaconVisualState {
  if (variant === "cart") return getCartBeaconVisualState(status);
  if (variant === "exit") return getExitBeaconVisualState(status);
  return { ...STANDARD_BEACON_STATES[status] };
}

function mapBeaconAndExitMarkers(
  beaconZoneId: string,
  exitZoneId: string,
  activeSet: ReadonlySet<string>,
  completed: boolean,
): readonly MissionObjectiveMarkerDescriptor[] {
  const beaconLit = activeSet.has(beaconZoneId);
  const status: ObjectiveBeaconStatus = completed ? "completed" : beaconLit ? "lit" : "unlit";
  return [
    {
      id: `beacon:${beaconZoneId}`,
      zoneId: beaconZoneId,
      variant: "beacon",
      status,
      label: completed ? "Farol concluído" : beaconLit ? "Farol aceso" : "Farol apagado",
    },
    {
      id: `exit:${exitZoneId}`,
      zoneId: exitZoneId,
      variant: "exit",
      status,
      label: completed ? "Saída alcançada" : beaconLit ? "Saída liberada" : "Saída selada",
    },
  ];
}

function mapEscortCartMarkers(
  originZoneId: string,
  destinationZoneId: string,
  cartZoneId: string | undefined,
  completed: boolean,
): readonly MissionObjectiveMarkerDescriptor[] {
  const cartZone = cartZoneId ?? originZoneId;
  const reached = completed || cartZone === destinationZoneId;
  const status: ObjectiveBeaconStatus = reached ? "completed" : "lit";
  return [
    {
      id: `cart:${cartZone}`,
      zoneId: cartZone,
      variant: "cart",
      status,
      label: reached ? "Carroça entregue" : "Carroça de suprimentos",
    },
    {
      id: `exit:${destinationZoneId}`,
      zoneId: destinationZoneId,
      variant: "exit",
      status,
      label: reached ? "Destino concluído" : "Destino da carroça",
    },
  ];
}

export function mapMissionObjectiveMarkers(
  objective: MissionObjective,
  activeBeaconZones: readonly string[],
  options: { readonly cartZoneId?: string; readonly missionCompleted?: boolean } = {},
): readonly MissionObjectiveMarkerDescriptor[] {
  const activeSet = new Set(activeBeaconZones);
  const completed = options.missionCompleted === true;
  if (objective.kind === "beacon_and_exit") {
    return mapBeaconAndExitMarkers(
      objective.beaconZoneId,
      objective.exitZoneId,
      activeSet,
      completed,
    );
  }
  if (objective.kind === "escort_cart") {
    return mapEscortCartMarkers(
      objective.originZoneId,
      objective.destinationZoneId,
      options.cartZoneId,
      completed,
    );
  }
  return objective.beaconZoneIds.map((zoneId, index) => {
    const isLit = activeSet.has(zoneId);
    const status: ObjectiveBeaconStatus = completed ? "completed" : isLit ? "lit" : "unlit";
    return {
      id: `beacon:${zoneId}:${index + 1}`,
      zoneId,
      variant: "beacon" as const,
      status,
      label: completed
        ? `Farol ${index + 1} concluído`
        : isLit
          ? `Farol ${index + 1} aceso`
          : `Farol ${index + 1} apagado`,
    };
  });
}
