import {
  getZombieTargetingPriority,
  type ZombieCategory,
} from "../../../../packages/engine/combat/index.ts";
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

function toPriorityCategory(typeId: string): ZombieCategory {
  if (typeId === "fatty") return "fatty";
  if (typeId === "abomination") return "abomination";
  if (typeId === "runner") return "runner";
  if (typeId === "necromancer") return "necromancer";
  return "walker";
}

export function computeAttackPriorityHint(params: {
  readonly match: PlayableMatchState;
  readonly activeCharacterId: string;
  readonly activeZoneId: ZoneId | null;
  readonly interactionMode: InteractionMode;
  readonly hasRangedOrMagicWeapon: boolean;
  readonly hasMeleeWeapon: boolean;
  readonly hoveredEnemyId: string | null;
  readonly isHoveredEnemyValidAttackTarget: boolean;
}): string | null {
  const {
    match,
    activeCharacterId,
    activeZoneId,
    interactionMode,
    hasRangedOrMagicWeapon,
    hasMeleeWeapon,
    hoveredEnemyId,
    isHoveredEnemyValidAttackTarget,
  } = params;
  if (!hasRangedOrMagicWeapon) return null;

  const hoveredEnemy =
    hoveredEnemyId !== null && isHoveredEnemyValidAttackTarget
      ? match.enemies.find((enemy) => enemy.id === hoveredEnemyId && enemy.health > 0)
      : undefined;

  if (hoveredEnemy !== undefined) {
    const isSameZoneMelee = hoveredEnemy.zoneId === activeZoneId && hasMeleeWeapon;
    if (isSameZoneMelee) {
      return interactionMode === "attack"
        ? "Prioridade à distância: Lerdo → Bruto/Abom. → Corredor → Necromante"
        : null;
    }
    const enemiesInZone = match.enemies.filter(
      (enemy) => enemy.health > 0 && enemy.zoneId === hoveredEnemy.zoneId,
    );
    const hoveredCat = toPriorityCategory(hoveredEnemy.typeId);
    const tieBreak: "fatty" | "abomination" =
      hoveredCat === "abomination" ? "abomination" : "fatty";
    const sorted = [...enemiesInZone].toSorted(
      (a, b) =>
        getZombieTargetingPriority(toPriorityCategory(a.typeId), tieBreak) -
        getZombieTargetingPriority(toPriorityCategory(b.typeId), tieBreak),
    );
    const topEnemy = sorted[0];
    if (topEnemy === undefined) return null;
    const topCat = toPriorityCategory(topEnemy.typeId);
    const topName = match.enemyDefinitions[topEnemy.typeId]?.name ?? topEnemy.typeId;
    const hoveredName = match.enemyDefinitions[hoveredEnemy.typeId]?.name ?? hoveredEnemy.typeId;
    const alliesInZoneCount = match.participants.filter((p) => {
      if (p.characterId === activeCharacterId) return false;
      const ch = match.characters[p.characterId];
      const z = match.navigation.entities[p.characterId]?.zoneId ?? ch.zoneId;
      return (
        ch.health > 0 &&
        match.mission.survivors[p.characterId]?.escaped !== true &&
        z === hoveredEnemy.zoneId
      );
    }).length;
    const ffSuffix = alliesInZoneCount > 0 ? " · Risco de fogo amigo!" : "";

    if (topCat !== hoveredCat) {
      return `Prioridade à distância: acertos vão primeiro em ${topName}${ffSuffix}`;
    }
    const hasWalker = enemiesInZone.some((e) => toPriorityCategory(e.typeId) === "walker");
    const hasFatty = enemiesInZone.some((e) => toPriorityCategory(e.typeId) === "fatty");
    const hasAbom = enemiesInZone.some((e) => toPriorityCategory(e.typeId) === "abomination");
    if (
      !hasWalker &&
      hasFatty &&
      hasAbom &&
      (hoveredCat === "fatty" || hoveredCat === "abomination")
    ) {
      return `Desempate Bruto/Abominação: clicando em ${hoveredName} você prioriza este alvo${ffSuffix}`;
    }
    if (alliesInZoneCount > 0) {
      return `Prioridade à distância: ${topName} · Atenção: erros causam fogo amigo (com Armadura)`;
    }
    if (interactionMode === "attack") {
      return `Prioridade à distância: ${topName} (Lerdo → Bruto/Abom. → Corredor → Necromante)`;
    }
    return null;
  }

  if (interactionMode === "attack") {
    return "Escolha um alvo · Prioridade à distância: Lerdo → Bruto/Abom. → Corredor → Necromante";
  }
  return null;
}

export function computeModeHint(params: {
  readonly activeCharacterName: string;
  readonly activeCharacterActions: number;
  readonly interactionMode: InteractionMode;
  readonly activeSkillName?: string | null;
  readonly activeEnchantmentName?: string | null;
  readonly activeWeaponLabel?: string | null;
  readonly attackPriorityHint?: string | null;
}): string {
  const {
    activeCharacterName,
    activeCharacterActions,
    interactionMode,
    activeSkillName,
    activeEnchantmentName,
    activeWeaponLabel,
    attackPriorityHint,
  } = params;
  const hasPriorityHint =
    attackPriorityHint !== undefined && attackPriorityHint !== null && attackPriorityHint !== "";
  const weaponPrefix =
    activeWeaponLabel !== undefined && activeWeaponLabel !== null && activeWeaponLabel !== ""
      ? `[${activeWeaponLabel}] `
      : "";
  const prompt =
    interactionMode === "skill" && activeSkillName !== undefined && activeSkillName !== null
      ? activeSkillName
      : interactionMode === "dragon_bile"
        ? "Escolha uma zona destacada (alcance 0–1) para lançar Bile de Dragão"
        : interactionMode === "dragon_fire"
          ? "Escolha uma zona com Bile de Dragão (alcance 0–1) — ATENÇÃO: incinera tudo na zona!"
          : interactionMode === "repulse_source"
            ? "Repulsão: escolha uma zona destacada com zumbis (alcance 0–1)"
            : interactionMode === "repulse_destination"
              ? "Repulsão: escolha a zona adjacente para onde empurrar os zumbis"
              : interactionMode === "enchantment_target"
                ? `${activeEnchantmentName !== undefined && activeEnchantmentName !== null && activeEnchantmentName !== "" ? activeEnchantmentName : "Encantamento"}: clique no sobrevivente alvo (no tabuleiro ou na lista lateral)`
                : interactionMode === "attack"
                  ? hasPriorityHint
                    ? `${weaponPrefix}${attackPriorityHint}`
                    : `${weaponPrefix}Escolha um zumbi ao alcance`
                  : interactionMode === "door"
                    ? "Escolha a porta adjacente"
                    : interactionMode === "move"
                      ? "Escolha o destino"
                      : "";
  const base = `Vez de ${activeCharacterName} · ${activeCharacterActions} ${activeCharacterActions === 1 ? "ação" : "ações"}`;
  if (prompt) {
    return `${base} · ${prompt} (Esc cancela)`;
  }
  if (hasPriorityHint) {
    return `${base} · ${attackPriorityHint}`;
  }
  return base;
}
