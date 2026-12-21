import type {
  CombatResultView,
  EventLogFilterOptions,
  FormattedCombatResult,
  FormattedDieResult,
  FormattedLogEntry,
  FormattedMissionStatus,
  HudLogEntry,
  MissionStatusView,
} from "../types.ts";
import {
  ENEMY_TYPE_LABELS,
  EVENT_CATEGORY_LABELS,
  MISSION_STATUS_LABELS,
  PHASE_LABELS,
  normalizeSearchText,
  resolveRejectionMessage,
  type CommandRejectionExplainer,
} from "./labels.ts";

export function formatCombatResult(result: CombatResultView): FormattedCombatResult {
  const effectiveList = result.effectiveRolls ?? result.rolls;
  const dice: FormattedDieResult[] = result.rolls.map((raw, index) => {
    const effective = effectiveList[index] ?? raw;
    return {
      index,
      raw,
      effective,
      isHit: effective >= result.accuracy,
    };
  });

  const eliminatedCount = result.eliminatedEnemies.length;
  const eliminatedLabel =
    eliminatedCount === 0
      ? null
      : eliminatedCount === 1
        ? `Eliminado: ${result.eliminatedEnemies[0]?.name ?? "Inimigo"}`
        : `${eliminatedCount} eliminados: ${result.eliminatedEnemies.map((e) => e.name).join(", ")}`;

  const armorBlocked = result.armorBlocked === true;

  return {
    attackId: result.attackId,
    headline: `${result.attackerName} atacou ${result.targetName} com ${result.weaponName}`,
    thresholdLabel: `${result.accuracy}+`,
    dice,
    hitsLabel: `${result.hits} ${result.hits === 1 ? "acerto" : "acertos"}`,
    damageLabel: armorBlocked
      ? "Bloqueado por armadura (0 de dano)"
      : `${result.totalDamage} de dano`,
    armorBlocked,
    eliminatedLabel,
    xpLabel: `+${result.xpGained} XP`,
    isHitSuccess: result.hits > 0 && !armorBlocked,
  };
}

export function formatQuestRequirementPt(
  req: NonNullable<MissionStatusView["officialQuest"]>["requirements"][number],
  mission: MissionStatusView,
  takenTokens: number,
  totalTokens: number,
): string {
  switch (req.kind) {
    case "take_all_objectives":
      return `Coletar todos os objetivos (${takenTokens}/${totalTokens})`;
    case "take_specific_objective": {
      const done = Boolean(mission.objectiveTokens?.[req.objectiveId]?.taken);
      return done ? "Objetivo-chave coletado" : "Coletar objetivo-chave";
    }
    case "take_vault_artifacts": {
      const taken = mission.vaultArtifactsTakenCount ?? 0;
      return `Coletar artefatos de cofre (${taken}/${req.count})`;
    }
    case "kill_enemy_type": {
      const killed = mission.killedEnemiesByType?.[req.enemyType] ?? 0;
      const enemyName = ENEMY_TYPE_LABELS[req.enemyType] ?? req.enemyType;
      return `Eliminar ${enemyName} (${killed}/${req.count})`;
    }
    case "reach_danger_level":
      return "Alcançar Nível Vermelho (43+ XP)";
    case "gather_food_cards":
      return "Reunir provisões (Água, Maçãs e Carne Salgada)";
    case "all_survivors_in_zone_end_phase":
      return `Reunir o grupo em ${req.zoneId}`;
    case "all_survivors_escape":
      return `Evacuar pela saída ${req.exitZoneId}`;
    case "consolidate_all_spawns_in_zone":
      return `Concentrar zonas de spawn em ${req.targetZoneId}`;
    case "trigger_dragon_fire_in_zone":
      return `Acender Fogo de Dragão em ${req.targetZoneId}`;
    default:
      return "Cumprir objetivo da missão";
  }
}

export function formatMissionStatus(mission: MissionStatusView): FormattedMissionStatus {
  const activeBeacons = new Set(mission.activeBeaconZones);
  const tokenList = Object.values(mission.objectiveTokens ?? {});
  const totalTokens = tokenList.length;
  const takenTokens = tokenList.filter((t) => t.taken).length;

  let objectiveTitle: string;
  let objectiveProgressText: string;
  let counterLabel = "Faróis";
  let beaconsCountText: string;

  if (mission.officialQuest || totalTokens > 0) {
    const quest = mission.officialQuest;
    objectiveTitle = quest
      ? `Quest ${quest.questNumber} · ${quest.officialTitle}`
      : mission.missionName;

    if (quest) {
      const parts = quest.requirements.map((req) =>
        formatQuestRequirementPt(req, mission, takenTokens, totalTokens),
      );
      if (quest.finalRequirement) {
        parts.push(
          formatQuestRequirementPt(quest.finalRequirement, mission, takenTokens, totalTokens),
        );
      }
      objectiveProgressText =
        parts.length > 0 ? parts.join(" · ") : `Coletar objetivos (${takenTokens}/${totalTokens})`;
    } else {
      objectiveProgressText = `Coletar objetivos no tabuleiro (${takenTokens}/${totalTokens})`;
    }

    if (totalTokens > 0) {
      counterLabel = "Objetivos";
      beaconsCountText = `${takenTokens}/${totalTokens}`;
    } else {
      counterLabel = "Missão";
      beaconsCountText = quest ? `Quest ${quest.questNumber}` : "Ativa";
    }
  } else {
    switch (mission.objective.kind) {
      case "beacon_and_exit": {
        const beaconLit = activeBeacons.has(mission.objective.beaconZoneId);
        objectiveTitle = "Acender o farol e alcançar a saída";
        objectiveProgressText = beaconLit
          ? `Farol em ${mission.objective.beaconZoneId} aceso · Levar o grupo à saída ${mission.objective.exitZoneId}`
          : `Acender farol em ${mission.objective.beaconZoneId} e evacuar por ${mission.objective.exitZoneId}`;
        beaconsCountText = `${beaconLit ? 1 : 0}/1 farol`;
        break;
      }
      case "escort_cart": {
        const currentZone = mission.cartZoneId ?? mission.objective.originZoneId;
        const arrived = currentZone === mission.objective.destinationZoneId;
        objectiveTitle = "Escoltar a carroça até o refúgio";
        objectiveProgressText = arrived
          ? `Carroça chegou ao destino (${mission.objective.destinationZoneId})`
          : `Carroça em ${currentZone} → destino ${mission.objective.destinationZoneId}`;
        beaconsCountText = `${mission.activeBeaconZones.length} faróis`;
        break;
      }
      case "hold_beacons": {
        const [b1, b2] = mission.objective.beaconZoneIds;
        const litCount = (activeBeacons.has(b1) ? 1 : 0) + (activeBeacons.has(b2) ? 1 : 0);
        const held = mission.beaconHoldRounds ?? 0;
        objectiveTitle = "Manter dois faróis ativos";
        objectiveProgressText = `${litCount}/2 faróis acesos (${b1}, ${b2}) · Sustentados ${held}/${mission.objective.requiredRounds} rodadas`;
        beaconsCountText = `${litCount}/2 faróis`;
        break;
      }
    }
  }

  const isEnded = mission.status !== "in_progress" || mission.phase === "ended";
  const outcomeTitle =
    mission.status === "victory"
      ? "Vitória na Missão"
      : mission.status === "defeat"
        ? "Derrota — A Vigília Caiu"
        : null;

  const outcomeDescription =
    mission.status === "victory"
      ? (mission.outcomeReason ?? "Todos os objetivos da missão foram cumpridos.")
      : mission.status === "defeat"
        ? (mission.outcomeReason ?? "As luzes se apagaram ou o grupo foi abatido.")
        : null;

  return {
    missionId: mission.missionId,
    missionName: mission.missionName,
    roundLabel: `Rodada ${mission.round}`,
    phase: mission.phase,
    phaseLabel: PHASE_LABELS[mission.phase],
    activePlayerName: mission.activePlayerName,
    status: mission.status,
    statusLabel: MISSION_STATUS_LABELS[mission.status],
    objectiveTitle,
    objectiveProgressText,
    counterLabel,
    beaconsCountText,
    litZonesCount: mission.litZones.length,
    pressureLevel: Math.max(0, mission.pressureLevel),
    isEnded,
    outcomeTitle,
    outcomeDescription,
  };
}

export function formatEventLog(
  entries: readonly HudLogEntry[],
  options: EventLogFilterOptions = {},
  explainRejection?: CommandRejectionExplainer,
): readonly FormattedLogEntry[] {
  const { query = "", category = "all", limit, order = "desc" } = options;
  const normalizedQuery = normalizeSearchText(query);

  const sorted = [...entries];
  sorted.sort((a, b) => (order === "asc" ? a.sequence - b.sequence : b.sequence - a.sequence));

  const formatted: FormattedLogEntry[] = [];

  for (const entry of sorted) {
    if (category !== "all" && entry.category !== category) {
      continue;
    }

    const displayMessage =
      entry.category === "rejection" || entry.rejectionCode !== undefined
        ? resolveRejectionMessage(entry.rejectionCode, entry.message, explainRejection)
        : entry.message;

    if (normalizedQuery.length > 0) {
      const searchable = normalizeSearchText(
        `${entry.actorName ?? ""} ${displayMessage} ${EVENT_CATEGORY_LABELS[entry.category]} ${entry.rejectionCode ?? ""}`,
      );
      if (!searchable.includes(normalizedQuery)) {
        continue;
      }
    }

    formatted.push({
      id: entry.id,
      sequence: entry.sequence,
      timestamp: entry.timestamp,
      category: entry.category,
      categoryLabel: EVENT_CATEGORY_LABELS[entry.category],
      actorName: entry.actorName,
      displayMessage,
      rejectionCode: entry.rejectionCode,
      round: entry.round,
    });

    if (limit !== undefined && limit >= 0 && formatted.length >= limit) {
      break;
    }
  }

  return formatted;
}
