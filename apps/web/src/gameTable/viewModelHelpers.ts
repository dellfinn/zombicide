import type { ZoneId } from "../../../../packages/engine/navigation/index.ts";
import type { PlayableMatchState } from "../../../../packages/engine/scenarios/index.ts";
import {
  SOLO_DIFFICULTY_META,
  type SoloCommand,
  type SoloDifficulty,
} from "../../../../packages/engine/singleplayer/index.ts";
import type { MissionStatusView } from "../visual/hud/index.ts";
import type { InteractionMode } from "./helpers.ts";
import { isSinglePlayerRoomCode } from "./stateHelpers.ts";

export interface ContextualInteractionView {
  readonly enabled: boolean;
  readonly label: string;
  readonly shortLabel: string;
  readonly disabledReason: string | null;
  readonly command: SoloCommand | null;
}

export function computeContextualInteraction(params: {
  readonly match: PlayableMatchState;
  readonly selectedCharacterId: string;
  readonly activeCharacterId: string;
  readonly activeCharacterActions: number;
  readonly activeZoneId: ZoneId | null;
}): ContextualInteractionView {
  const { match, selectedCharacterId, activeCharacterId, activeCharacterActions, activeZoneId } =
    params;
  const isActiveMatch = match.mission.status === "in_progress";
  const isViewingActive = selectedCharacterId === activeCharacterId;
  const hasActions = activeCharacterActions > 0;
  const hasObjectiveTokens = Object.keys(match.mission.objectiveTokens ?? {}).length > 0;

  const untakenObjectiveHere =
    activeZoneId !== null
      ? Object.values(match.mission.objectiveTokens ?? {}).find(
          (t) => !t.taken && t.zoneId === activeZoneId,
        )
      : undefined;

  if (untakenObjectiveHere) {
    const enabled = isActiveMatch && isViewingActive && hasActions;
    return {
      enabled,
      label: "Coletar Objetivo (+5 XP)",
      shortLabel: "Objetivo",
      disabledReason: enabled
        ? null
        : !isViewingActive
          ? "Aguarde o turno deste sobrevivente."
          : "Sem ações restantes neste turno.",
      command: { type: "pickup_objective", objectiveId: untakenObjectiveHere.id },
    };
  }

  const vaultHere =
    activeZoneId !== null
      ? Object.values(match.mission.vaults ?? {}).find(
          (v) => v.zoneId === activeZoneId && v.remainingArtifacts.length > 0,
        )
      : undefined;

  if (vaultHere) {
    const enabled = isActiveMatch && isViewingActive && hasActions;
    return {
      enabled,
      label: "Coletar Artefato do Cofre",
      shortLabel: "Artefato",
      disabledReason: enabled
        ? null
        : !isViewingActive
          ? "Aguarde o turno deste sobrevivente."
          : "Sem ações restantes neste turno.",
      command: { type: "pickup_vault_artifact", vaultId: vaultHere.id },
    };
  }

  if (match.exitZoneId !== null && activeZoneId === match.exitZoneId) {
    const zombiesAtExit = match.enemies.some((e) => e.health > 0 && e.zoneId === match.exitZoneId);
    const alreadyEscaped = match.mission.survivors[activeCharacterId]?.escaped === true;
    const enabled =
      isActiveMatch && isViewingActive && hasActions && !zombiesAtExit && !alreadyEscaped;
    return {
      enabled,
      label: "Escapar pela Saída",
      shortLabel: "Escapar",
      disabledReason: enabled
        ? null
        : alreadyEscaped
          ? "Este sobrevivente já escapou pela saída."
          : zombiesAtExit
            ? "Elimine os zumbis na zona de saída antes de escapar."
            : !isViewingActive
              ? "Aguarde o turno deste sobrevivente."
              : "Sem ações restantes neste turno.",
      command: { type: "escape_exit" },
    };
  }

  if (activeZoneId !== null && match.beaconZones.includes(activeZoneId)) {
    const enabled = isActiveMatch && isViewingActive && hasActions;
    return {
      enabled,
      label: "Acender Farol",
      shortLabel: "Farol",
      disabledReason: enabled
        ? null
        : !isViewingActive
          ? "Aguarde o turno deste sobrevivente."
          : "Sem ações restantes neste turno.",
      command: { type: "interact" },
    };
  }

  return {
    enabled: false,
    label: hasObjectiveTokens ? "Coletar Objetivo" : "Acender Farol",
    shortLabel: hasObjectiveTokens ? "Objetivo" : "Farol",
    disabledReason: hasObjectiveTokens
      ? "Mova-se até uma zona com token de objetivo para coletá-lo."
      : "Nenhum farol ou ponto de interação nesta zona.",
    command: null,
  };
}

export function resolveEffectiveExitZoneId(match: PlayableMatchState): ZoneId | null {
  if (match.exitZoneId !== null) return match.exitZoneId;
  if (
    !match.missionDefinition.officialQuest &&
    match.missionDefinition.objective.kind === "beacon_and_exit"
  ) {
    return match.missionDefinition.objective.exitZoneId;
  }
  return null;
}

export function buildMissionStatusView(params: {
  readonly match: PlayableMatchState;
  readonly activeCharacterName: string;
  readonly roomCode?: string | null;
  readonly difficulty: SoloDifficulty;
}): MissionStatusView {
  const { match, activeCharacterName, roomCode, difficulty } = params;
  return {
    missionId: match.missionDefinition.id,
    missionName: !isSinglePlayerRoomCode(roomCode)
      ? `${match.missionDefinition.name} · Sala ${roomCode}`
      : `${match.missionDefinition.name} · Solo (${SOLO_DIFFICULTY_META[difficulty].label})`,
    round: match.round,
    phase: match.mission.status === "in_progress" ? "players" : "ended",
    activePlayerId: match.activePlayerId,
    activePlayerName: activeCharacterName,
    status: match.mission.status,
    objective: match.missionDefinition.objective,
    officialQuest: match.missionDefinition.officialQuest,
    objectiveTokens: match.mission.objectiveTokens,
    killedEnemiesByType: match.mission.killedEnemiesByType,
    vaultArtifactsTakenCount: Object.values(match.mission.vaults ?? {}).reduce(
      (sum, vault) => sum + vault.takenArtifacts.length,
      0,
    ),
    activeBeaconZones: match.mission.activeBeaconZones,
    litZones: match.mission.litZones,
    pressureLevel: match.pressure.level,
    outcomeReason: match.mission.outcomeReason,
  };
}

export function computeModeHint(params: {
  readonly activeCharacterName: string;
  readonly activeCharacterActions: number;
  readonly interactionMode: InteractionMode;
  readonly activeSkillName?: string | null;
}): string {
  const { activeCharacterName, activeCharacterActions, interactionMode, activeSkillName } = params;
  const prompt =
    interactionMode === "skill" && activeSkillName !== undefined && activeSkillName !== null
      ? activeSkillName
      : interactionMode === "attack"
        ? "Escolha um zumbi ao alcance"
        : interactionMode === "door"
          ? "Escolha a porta adjacente"
          : interactionMode === "move"
            ? "Escolha o destino"
            : "";
  return (
    `Vez de ${activeCharacterName} · ${activeCharacterActions} ${activeCharacterActions === 1 ? "ação" : "ações"}` +
    (prompt ? ` · ${prompt} (Esc cancela)` : "")
  );
}
