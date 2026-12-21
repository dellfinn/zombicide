/* oxlint-disable max-lines, max-lines-per-function -- Handlers de objetivos, portas coloridas e artefatos de Vaults */
import type {
  MissionCommand,
  MissionCommandResult,
  MissionDefinition,
  MissionEvent,
  MissionState,
  ObjectiveTokenState,
} from "../../types.ts";

export function handleTakeObjective(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "TAKE_OBJECTIVE" }>,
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
  const tokenDef = (definition.objectiveTokens ?? []).find((t) => t.id === command.objectiveId);
  const tokenState = state.objectiveTokens?.[command.objectiveId];
  if (!tokenDef || !tokenState) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_OBJECTIVE",
      errorMessage: `Token de objetivo "${command.objectiveId}" não existe nesta missão.`,
      events: [],
    };
  }
  if (tokenState.taken) {
    return {
      ok: false,
      state,
      errorCode: "OBJECTIVE_ALREADY_TAKEN",
      errorMessage: `Token de objetivo "${command.objectiveId}" já foi coletado.`,
      events: [],
    };
  }
  if (survivor.zoneId !== tokenState.zoneId) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente "${survivor.id}" precisa estar em "${tokenState.zoneId}" para coletar o objetivo.`,
      events: [],
    };
  }

  const xpAwarded = tokenDef.xpReward ?? 5;
  const nextTokens: Record<string, ObjectiveTokenState> = {
    ...state.objectiveTokens,
    [tokenState.id]: {
      ...tokenState,
      revealed: true,
      taken: true,
      takenBySurvivorId: survivor.id,
    },
  };

  const allObjectivesNowTaken = Object.values(nextTokens).every((t) => t.taken);
  const unlockedDoors = new Set(state.unlockedDoorIds ?? []);
  const activeSpawns = [...(state.activeSpawnZones ?? [])];
  const activeSpawnColors = new Set(state.activatedSpawnColors ?? []);
  const events: MissionEvent[] = [
    {
      type: "OBJECTIVE_TAKEN",
      objectiveId: tokenState.id,
      zoneId: tokenState.zoneId,
      survivorId: survivor.id,
      color: tokenState.color,
      xpAwarded,
    },
  ];

  // Desbloqueio de portas coloridas (blue/green ou all_objectives)
  for (const door of definition.coloredDoors ?? []) {
    if (unlockedDoors.has(door.doorId)) continue;
    const matchesColor =
      door.unlockCondition.kind === "objective_color" &&
      door.unlockCondition.color === tokenState.color;
    const matchesAll = door.unlockCondition.kind === "all_objectives" && allObjectivesNowTaken;
    if (matchesColor || matchesAll) {
      unlockedDoors.add(door.doorId);
      events.push({
        type: "DOOR_UNLOCKED",
        doorId: door.doorId,
        color: door.color,
        unlockedByObjectiveId: tokenState.id,
      });
    }
  }

  // Ativação de Spawn Zones coloridas (blue/green)
  if (tokenState.color === "blue" || tokenState.color === "green") {
    for (const coloredSpawn of definition.coloredSpawnZones ?? []) {
      if (coloredSpawn.color === tokenState.color && !activeSpawnColors.has(coloredSpawn.color)) {
        activeSpawnColors.add(coloredSpawn.color);
        if (!activeSpawns.includes(coloredSpawn.zoneId)) {
          activeSpawns.push(coloredSpawn.zoneId);
        }
        events.push({
          type: "SPAWN_ZONE_ACTIVATED",
          zoneId: coloredSpawn.zoneId,
          color: coloredSpawn.color,
        });
      }
    }
  }

  // Triggers especiais da Quest definidos no token
  for (const trigger of tokenDef.triggers ?? []) {
    events.push({
      type: "QUEST_RULE_TRIGGERED",
      triggerKind: trigger.kind,
      zoneId: tokenState.zoneId,
      survivorId: survivor.id,
      objectiveId: tokenState.id,
    });
  }

  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          xp: (survivor.xp ?? 0) + xpAwarded,
        },
      },
      objectiveTokens: nextTokens,
      unlockedDoorIds: [...unlockedDoors],
      activeSpawnZones: activeSpawns,
      activatedSpawnColors: [...activeSpawnColors],
      activeSpawnTokenCount: Math.max(state.activeSpawnTokenCount ?? 0, activeSpawns.length),
    },
    events,
  };
}

export function handleOpenColoredDoor(
  definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "OPEN_COLORED_DOOR" }>,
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
  const doorDef = (definition.coloredDoors ?? []).find((d) => d.doorId === command.doorId);
  if (!doorDef) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_DOOR",
      errorMessage: `Porta colorida "${command.doorId}" não existe nesta missão.`,
      events: [],
    };
  }
  if (!doorDef.zones.includes(survivor.zoneId)) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente "${survivor.id}" precisa estar adjacente à porta "${doorDef.doorId}".`,
      events: [],
    };
  }
  const isUnlocked =
    doorDef.unlockCondition.kind === "always_openable" ||
    (state.unlockedDoorIds ?? []).includes(doorDef.doorId);
  if (!isUnlocked) {
    return {
      ok: false,
      state,
      errorCode: "DOOR_LOCKED",
      errorMessage: `A porta ${doorDef.color} ("${doorDef.doorId}") está trancada até cumprir a condição da Quest.`,
      events: [],
    };
  }

  const opened = new Set([...(state.openedDoorIds ?? []), doorDef.doorId]);
  return {
    ok: true,
    state: {
      ...state,
      openedDoorIds: [...opened],
    },
    events: [
      {
        type: "COLORED_DOOR_OPENED",
        doorId: doorDef.doorId,
        color: doorDef.color,
        survivorId: survivor.id,
      },
    ],
  };
}

export function handleTakeVaultArtifact(
  _definition: MissionDefinition,
  state: MissionState,
  command: Extract<MissionCommand, { type: "TAKE_VAULT_ARTIFACT" }>,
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
  const vaultState = state.vaults?.[command.vaultId];
  if (!vaultState) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_VAULT",
      errorMessage: `Vault "${command.vaultId}" não existe nesta missão.`,
      events: [],
    };
  }
  if (survivor.zoneId !== vaultState.zoneId) {
    return {
      ok: false,
      state,
      errorCode: "NOT_AT_TARGET_ZONE",
      errorMessage: `Sobrevivente "${survivor.id}" precisa estar dentro do Vault "${vaultState.zoneId}" para coletar artefatos.`,
      events: [],
    };
  }
  if (vaultState.remainingArtifacts.length === 0) {
    return {
      ok: false,
      state,
      errorCode: "NO_VAULT_ARTIFACTS",
      errorMessage: `Vault "${vaultState.id}" não possui mais artefatos disponíveis.`,
      events: [],
    };
  }

  const artifactIndex =
    command.artifactId !== undefined
      ? vaultState.remainingArtifacts.indexOf(command.artifactId)
      : 0;
  if (artifactIndex === -1) {
    return {
      ok: false,
      state,
      errorCode: "NO_VAULT_ARTIFACTS",
      errorMessage: `Artefato "${command.artifactId}" não está disponível no Vault "${vaultState.id}".`,
      events: [],
    };
  }

  const artifactId = vaultState.remainingArtifacts[artifactIndex];
  const nextRemaining = [
    ...vaultState.remainingArtifacts.slice(0, artifactIndex),
    ...vaultState.remainingArtifacts.slice(artifactIndex + 1),
  ];

  return {
    ok: true,
    state: {
      ...state,
      survivors: {
        ...state.survivors,
        [survivor.id]: {
          ...survivor,
          vaultArtifactsTaken: [...(survivor.vaultArtifactsTaken ?? []), artifactId],
        },
      },
      vaults: {
        ...state.vaults,
        [vaultState.id]: {
          ...vaultState,
          remainingArtifacts: nextRemaining,
          takenArtifacts: [...vaultState.takenArtifacts, artifactId],
        },
      },
    },
    events: [
      {
        type: "VAULT_ARTIFACT_TAKEN",
        vaultId: vaultState.id,
        zoneId: vaultState.zoneId,
        survivorId: survivor.id,
        artifactId,
        actionCost: 1,
        countsAsSearch: false,
      },
    ],
  };
}
