import type {
  ActionAvailability,
  ActionBarExtraAvailability,
  CharacterSheetViewModel,
  CombatResultView,
  DangerLevel,
  EventLogFilterOptions,
  FormattedCharacterSheet,
  FormattedCombatResult,
  FormattedDangerLevel,
  FormattedDieResult,
  FormattedEquipmentSlot,
  FormattedLogEntry,
  FormattedMissionStatus,
  HudActionButtonView,
  HudActionIntent,
  HudActionKind,
  HudEventCategory,
  HudLogEntry,
  HudMatchPhase,
  MissionStatus,
  MissionStatusView,
} from "./types";

export type CommandRejectionExplainer = (code: string | undefined, fallback?: string) => string;

/**
 * Tabela espelhada exatamente de `packages/engine/view/projection.ts` (`explainCommandRejection`)
 * para funcionar tanto no bundle Vite quanto em testes Node 26 sem violar `TS5097` no `tsconfig.json` do `@vigilia/web`.
 * O integrador também pode injetar `explainCommandRejection` diretamente via parâmetro `explainRejection`.
 */
const DEFAULT_REJECTION_MESSAGES: Readonly<Record<string, string>> = {
  DOOR_CLOSED: "A porta está fechada. Abra o portão antes de atravessar.",
  DOOR_LOCKED: "Esta porta está trancada.",
  PATH_BLOCKED: "Passagem bloqueada por parede ou obstáculo.",
  NOT_ADJACENT: "Destino não é adjacente à zona atual.",
  INSUFFICIENT_ACTIONS: "Saldo de ações insuficiente para executar esta ação.",
  INVALID_PLAYER: "Ação fora do turno ou entidade controlada por outro jogador.",
  DECK_EXHAUSTED: "Baralho e pilha de descarte esgotados.",
  INVENTORY_FULL: "Inventário sem espaço disponível.",
  NOT_SAME_ZONE: "Os personagens precisam estar na mesma zona para trocar.",
  OUT_OF_RANGE: "Alvo fora do alcance da arma equipada.",
  NO_LINE_OF_SIGHT: "Sem linha de visão até o alvo.",
  TARGET_ALREADY_DEFEATED: "Este inimigo já foi derrotado.",
};

const DANGER_LEVEL_MAP: Readonly<Record<DangerLevel, FormattedDangerLevel>> = {
  blue: { level: "blue", label: "Azul", badgeClass: "blue" },
  yellow: { level: "yellow", label: "Amarelo", badgeClass: "yellow" },
  orange: { level: "orange", label: "Laranja", badgeClass: "orange" },
  red: { level: "red", label: "Vermelho", badgeClass: "red" },
};

const PHASE_LABELS: Readonly<Record<HudMatchPhase, string>> = {
  players: "Fase dos Jogadores",
  enemies: "Fase dos Inimigos",
  spawn: "Fase de Surgimento",
  ended: "Partida Encerrada",
};

const MISSION_STATUS_LABELS: Readonly<Record<MissionStatus, string>> = {
  in_progress: "Em andamento",
  victory: "Vitória",
  defeat: "Derrota",
};

const EVENT_CATEGORY_LABELS: Readonly<Record<HudEventCategory, string>> = {
  system: "Sistema",
  action: "Ação",
  combat: "Combate",
  mission: "Missão",
  rejection: "Recusa",
};

function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replaceAll(/[\u0300-\u036F]/g, "")
    .toLowerCase()
    .trim();
}

export function resolveRejectionMessage(
  code: string | undefined,
  fallback = "Ação não permitida no estado atual.",
  explainRejection?: CommandRejectionExplainer,
): string {
  if (explainRejection) {
    return explainRejection(code, fallback);
  }
  if (code === undefined || code === "") return fallback;
  return DEFAULT_REJECTION_MESSAGES[code] ?? fallback;
}

export function selectSurvivorSheet(
  sheets: readonly CharacterSheetViewModel[],
  selectedCharacterId: string | null,
): CharacterSheetViewModel | null {
  if (sheets.length === 0) return null;
  if (selectedCharacterId !== null) {
    const exact = sheets.find((sheet) => sheet.characterId === selectedCharacterId);
    if (exact) return exact;
  }
  const active = sheets.find((sheet) => sheet.isActiveTurn);
  return active ?? sheets[0] ?? null;
}

export function formatCharacterSheet(sheet: CharacterSheetViewModel): FormattedCharacterSheet {
  const safeMaxHealth = Math.max(sheet.maxHealth, 1);
  const clampedHealth = Math.max(0, Math.min(sheet.health, safeMaxHealth));
  const healthPercent = Math.round((clampedHealth / safeMaxHealth) * 100);

  const handCount = Math.max(sheet.handCapacity, sheet.hands.length);
  const handSlots: FormattedEquipmentSlot[] = Array.from({ length: handCount }, (_, index) => ({
    slotIndex: index,
    item: sheet.hands[index] ?? null,
    emptyLabel: `Mão ${index + 1} vazia`,
  }));

  const backpackCount = Math.max(sheet.backpackCapacity, sheet.backpack.length);
  const backpackSlots: FormattedEquipmentSlot[] = Array.from(
    { length: backpackCount },
    (_, index) => ({
      slotIndex: index,
      item: sheet.backpack[index] ?? null,
      emptyLabel: `Espaço ${index + 1} livre`,
    }),
  );

  const pressureLevel = Math.max(0, sheet.pressureLevel);

  return {
    characterId: sheet.characterId,
    name: sheet.name,
    controllerId: sheet.controllerId,
    zoneId: sheet.zoneId,
    health: clampedHealth,
    maxHealth: sheet.maxHealth,
    healthText: `${clampedHealth}/${sheet.maxHealth}`,
    healthPercent,
    isHealthCritical: clampedHealth > 0 && clampedHealth <= 1,
    isDefeated: clampedHealth <= 0,
    actionsRemaining: sheet.actionsRemaining,
    actionsText: String(sheet.actionsRemaining),
    xp: sheet.xp,
    danger: DANGER_LEVEL_MAP[sheet.dangerLevel],
    pressureLevel,
    pressureLabel: pressureLevel === 0 ? "Estável (0)" : `Pressão ${pressureLevel}`,
    isActiveTurn: sheet.isActiveTurn,
    unlockedSkills: sheet.unlockedSkills,
    handSlots,
    armor: sheet.armor,
    backpackSlots,
    handSummary: `${sheet.hands.length}/${sheet.handCapacity}`,
    backpackSummary: `${sheet.backpack.length}/${sheet.backpackCapacity}`,
  };
}

function findActionAvailability(
  actions: readonly ActionAvailability[],
  action: ActionAvailability["action"],
): ActionAvailability | undefined {
  return actions.find((entry) => entry.action === action);
}

export function mapActionBarItems(
  sheet: CharacterSheetViewModel | null,
  extra?: ActionBarExtraAvailability,
): readonly HudActionButtonView[] {
  const interactShortLabel = extra?.interactShortLabel ?? "Farol";
  if (!sheet) {
    const unavailableReason = "Nenhum sobrevivente selecionado.";
    return [
      {
        kind: "move",
        label: "Mover",
        shortLabel: "Mover",
        shortcut: "M",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "search",
        label: "Buscar",
        shortLabel: "Buscar",
        shortcut: "B",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "equip",
        label: "Equipar / Reorganizar",
        shortLabel: "Equipar",
        shortcut: "I",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "trade",
        label: "Trocar",
        shortLabel: "Trocar",
        shortcut: "T",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "attack",
        label: "Atacar",
        shortLabel: "Atacar",
        shortcut: "A",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: true,
      },
      {
        kind: "open_door",
        label: "Abrir Porta",
        shortLabel: "Porta",
        shortcut: "P",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "interact",
        label: extra?.interactLabel ?? "Acender Farol",
        shortLabel: interactShortLabel,
        shortcut: "F",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
      },
      {
        kind: "end_turn",
        label: "Encerrar Turno",
        shortLabel: "Encerrar",
        shortcut: "Enter",
        enabled: false,
        disabledReason: unavailableReason,
        isPrimary: false,
        isDestructive: true,
      },
    ];
  }

  const move = findActionAvailability(sheet.actions, "move");
  const search = findActionAvailability(sheet.actions, "search");
  const trade = findActionAvailability(sheet.actions, "trade");
  const attack = findActionAvailability(sheet.actions, "attack");
  const openDoor = findActionAvailability(sheet.actions, "open_door");
  const endTurn = findActionAvailability(sheet.actions, "end_turn");

  const defaultTurnBlock = !sheet.isActiveTurn
    ? "Aguarde o seu turno."
    : sheet.actionsRemaining <= 0
      ? "Sem ações restantes neste turno."
      : null;

  const hasInventoryItems =
    sheet.hands.length > 0 || sheet.backpack.length > 0 || sheet.armor !== null;
  const equipEnabled = extra?.canEquip ?? (defaultTurnBlock === null && hasInventoryItems);
  const equipDisabledReason = equipEnabled
    ? null
    : (extra?.equipDisabledReason ??
      defaultTurnBlock ??
      "Nenhum item no inventário para reorganizar.");

  const interactEnabled = extra?.canInteract ?? false;
  const interactDisabledReason = interactEnabled
    ? null
    : (extra?.interactDisabledReason ??
      defaultTurnBlock ??
      "Nenhum farol ou ponto de interação nesta zona.");

  return [
    {
      kind: "move",
      label: "Mover",
      shortLabel: "Mover",
      shortcut: "M",
      enabled: move?.enabled ?? false,
      disabledReason:
        move?.enabled === true
          ? null
          : (move?.disabledReason ?? defaultTurnBlock ?? "Ação indisponível."),
      isPrimary: false,
    },
    {
      kind: "search",
      label: "Buscar",
      shortLabel: "Buscar",
      shortcut: "B",
      enabled: search?.enabled ?? false,
      disabledReason:
        search?.enabled === true
          ? null
          : (search?.disabledReason ?? defaultTurnBlock ?? "Ação indisponível."),
      isPrimary: false,
    },
    {
      kind: "equip",
      label: "Equipar / Reorganizar",
      shortLabel: "Equipar",
      shortcut: "I",
      enabled: equipEnabled,
      disabledReason: equipDisabledReason,
      isPrimary: false,
    },
    {
      kind: "trade",
      label: "Trocar",
      shortLabel: "Trocar",
      shortcut: "T",
      enabled: trade?.enabled ?? false,
      disabledReason:
        trade?.enabled === true
          ? null
          : (trade?.disabledReason ?? defaultTurnBlock ?? "Ação indisponível."),
      isPrimary: false,
    },
    {
      kind: "attack",
      label: "Atacar",
      shortLabel: "Atacar",
      shortcut: "A",
      enabled: attack?.enabled ?? false,
      disabledReason:
        attack?.enabled === true
          ? null
          : (attack?.disabledReason ?? defaultTurnBlock ?? "Ação indisponível."),
      isPrimary: true,
    },
    {
      kind: "open_door",
      label: "Abrir Porta",
      shortLabel: "Porta",
      shortcut: "P",
      enabled: openDoor?.enabled ?? false,
      disabledReason:
        openDoor?.enabled === true
          ? null
          : (openDoor?.disabledReason ?? defaultTurnBlock ?? "Ação indisponível."),
      isPrimary: false,
    },
    {
      kind: "interact",
      label: extra?.interactLabel ?? "Acender Farol",
      shortLabel: interactShortLabel,
      shortcut: "F",
      enabled: interactEnabled,
      disabledReason: interactDisabledReason,
      isPrimary: false,
    },
    {
      kind: "end_turn",
      label: "Encerrar Turno",
      shortLabel: "Encerrar",
      shortcut: "Enter",
      enabled: endTurn?.enabled ?? false,
      disabledReason:
        endTurn?.enabled === true
          ? null
          : (endTurn?.disabledReason ??
            (sheet.isActiveTurn ? "Ação indisponível." : "Aguarde o seu turno.")),
      isPrimary: false,
      isDestructive: true,
    },
  ];
}

export function createHudActionIntent(kind: HudActionKind, characterId: string): HudActionIntent {
  return { type: kind, characterId };
}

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

const ENEMY_TYPE_LABELS: Readonly<Record<string, string>> = {
  walker: "Lerdo",
  runner: "Corredor",
  fatty: "Balofo",
  abomination: "Abominação",
  necromancer: "Necromante",
};

function formatQuestRequirementPt(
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
