import { awardSurvivorXp, type CharacterState } from "../../../characters/index.ts";
import { applyMissionCommand, evaluateMissionOutcome } from "../../../missions/index.ts";
import type { ZoneId } from "../../../navigation/index.ts";
import { createTrackedSeededRandom } from "../../../persistence/index.ts";
import type { SoloCommand, SoloCommandResult, SoloMatchState } from "../../types.ts";
import { syncMissionSurvivors, syncNavigationEntities } from "../stateSync.ts";
import type { SoloCommandContext } from "./context.ts";
import { applyObjectiveQuestTriggers } from "./movementObjectiveTriggers.ts";

function applyObjectiveDoorsAndTokens(
  state: SoloMatchState,
  missionRes: ReturnType<typeof applyMissionCommand>,
) {
  const nextDoors = { ...state.match.navigation.graph.doors };
  const unlockedDoors: string[] = [];
  for (const ev of missionRes.events) {
    if (ev.type === "DOOR_UNLOCKED" && nextDoors[ev.doorId]?.state === "locked") {
      nextDoors[ev.doorId] = { ...nextDoors[ev.doorId], state: "closed" };
      unlockedDoors.push(ev.doorId);
    }
  }
  const activatedColors = new Set<string>(missionRes.state.activatedSpawnColors ?? []);
  const nextSpawnTokens = state.spawnTokens.map((token) =>
    token.kind === "colored" && activatedColors.has(token.color)
      ? { ...token, active: true }
      : token,
  );
  return { nextDoors, unlockedDoors, nextSpawnTokens };
}

function formatObjectivePickupMessage(params: {
  readonly actorName: string;
  readonly revealedColor: string;
  readonly xpAwarded: number;
  readonly unlockedCount: number;
  readonly spawnActivated: boolean;
  readonly triggerNotes: readonly string[];
  readonly finalOutcome: SoloMatchState["match"]["mission"];
}): string {
  const { revealedColor, xpAwarded, unlockedCount, spawnActivated, triggerNotes, finalOutcome } =
    params;
  const colorLabel =
    revealedColor === "blue" ? "Azul" : revealedColor === "green" ? "Verde" : "Vermelho";
  const details: string[] = [`+${xpAwarded} XP`, "-1 ação"];
  if (unlockedCount > 0) details.push(`porta ${colorLabel.toLowerCase()} destrancada`);
  if (spawnActivated) details.push(`spawn ${colorLabel.toLowerCase()} ativado`);
  const triggerSuffix = triggerNotes.length > 0 ? ` ${triggerNotes.join(" ")}` : "";
  const victorySuffix =
    finalOutcome.status === "victory"
      ? ` Vitória: ${finalOutcome.outcomeReason ?? "Missão concluída!"}`
      : "";
  return `${params.actorName} coletou o objetivo (${colorLabel}) (${details.join(", ")}).${triggerSuffix}${victorySuffix}`;
}

function buildObjectiveNextMatchBase(
  state: SoloMatchState,
  missionState: SoloMatchState["match"]["mission"],
  nextDoors: SoloMatchState["match"]["navigation"]["graph"]["doors"],
  nextCharacters: Readonly<Record<string, CharacterState>>,
  nextSpawnTokens: SoloMatchState["spawnTokens"],
  trig: ReturnType<typeof applyObjectiveQuestTriggers>,
) {
  return {
    ...state.match,
    revision: state.match.revision + 1,
    navigation: syncNavigationEntities(
      { ...state.match.navigation, graph: { ...state.match.navigation.graph, doors: nextDoors } },
      nextCharacters,
      state.match.activePlayerId,
    ),
    mission: missionState,
    characters: nextCharacters,
    inventories: trig.inventories,
    equipmentDeck: trig.equipmentDeck,
    spawning: trig.spawning,
    enemies: trig.enemies,
    spawnZones: nextSpawnTokens.filter((t) => t.active).map((t) => t.zoneId),
  };
}

function buildObjectivePickupState(
  state: SoloMatchState,
  nextMatchBase: ReturnType<typeof buildObjectiveNextMatchBase>,
  nextSpawnTokens: SoloMatchState["spawnTokens"],
  trig: ReturnType<typeof applyObjectiveQuestTriggers>,
  xpAwarded: number,
  rngCallsConsumed: number,
) {
  const reSynced = syncMissionSurvivors(nextMatchBase.mission, nextMatchBase, nextSpawnTokens);
  const finalOutcome =
    reSynced.status === "in_progress"
      ? evaluateMissionOutcome(nextMatchBase.missionDefinition, reSynced, false).state
      : reSynced;
  const nextState: SoloMatchState = {
    ...state,
    rngCallsConsumed,
    zombieDeck: trig.zombieDeck,
    spawnTokens: nextSpawnTokens,
    freeReorganizeAllowedForCharId: null,
    match: { ...nextMatchBase, mission: finalOutcome },
    stats: { ...state.stats, totalXpEarned: state.stats.totalXpEarned + xpAwarded },
  };
  return { nextState, finalOutcome };
}

interface FinalizeObjectiveParams {
  readonly state: SoloMatchState;
  readonly ctx: SoloCommandContext;
  readonly actorZone: ZoneId;
  readonly objectiveId: string;
  readonly missionRes: ReturnType<typeof applyMissionCommand>;
}

function awardObjectiveXp(params: FinalizeObjectiveParams) {
  const { state, ctx, objectiveId, missionRes } = params;
  const { activeCharId, activeChar, activeDef } = ctx;
  const prevToken = state.match.mission.objectiveTokens?.[objectiveId];
  const takenEvent = missionRes.events.find((e) => e.type === "OBJECTIVE_TAKEN");
  const xpAwarded = takenEvent?.type === "OBJECTIVE_TAKEN" ? takenEvent.xpAwarded : 5;
  const revealedColor =
    takenEvent?.type === "OBJECTIVE_TAKEN" ? takenEvent.color : (prevToken?.color ?? "red");
  const xpRes = awardSurvivorXp(
    { ...activeChar, actionsRemaining: Math.max(0, activeChar.actionsRemaining - 1) },
    xpAwarded,
    activeDef?.skillTree,
  );
  const nextCharacters: Record<string, CharacterState> = {
    ...state.match.characters,
    [activeCharId]: xpRes.survivor,
  };
  return { xpAwarded, revealedColor, nextCharacters };
}

function finalizeObjectivePickup(params: FinalizeObjectiveParams): SoloCommandResult {
  const { state, ctx, actorZone, missionRes } = params;
  const { xpAwarded, revealedColor, nextCharacters } = awardObjectiveXp(params);
  const { nextDoors, unlockedDoors, nextSpawnTokens } = applyObjectiveDoorsAndTokens(
    state,
    missionRes,
  );
  const rng = createTrackedSeededRandom(state.match.seed, state.rngCallsConsumed);
  const trig = applyObjectiveQuestTriggers({
    state,
    activeCharId: ctx.activeCharId,
    actorZone,
    events: missionRes.events,
    nextDoors,
    nextSpawnTokens,
    nextCharacters,
    rngNext: rng.next,
  });
  const nextMatchBase = buildObjectiveNextMatchBase(
    state,
    missionRes.state,
    nextDoors,
    nextCharacters,
    nextSpawnTokens,
    trig,
  );
  const { nextState, finalOutcome } = buildObjectivePickupState(
    state,
    nextMatchBase,
    nextSpawnTokens,
    trig,
    xpAwarded,
    rng.checkpoint().callsConsumed,
  );
  return {
    ok: true,
    state: nextState,
    message: formatObjectivePickupMessage({
      actorName: ctx.actorName,
      revealedColor,
      xpAwarded,
      unlockedCount: unlockedDoors.length,
      spawnActivated: missionRes.events.some((e) => e.type === "SPAWN_ZONE_ACTIVATED"),
      triggerNotes: trig.triggerNotes,
      finalOutcome,
    }),
  };
}

export function handlePickupObjective(
  state: SoloMatchState,
  command: Extract<SoloCommand, { type: "pickup_objective" }>,
  ctx: SoloCommandContext,
): SoloCommandResult {
  const { activeCharId, activeChar, actorName } = ctx;
  if (activeChar.actionsRemaining <= 0) {
    return {
      ok: false,
      state,
      errorCode: "INSUFFICIENT_ACTIONS",
      message: `${actorName} não tem ações restantes para coletar o objetivo.`,
    };
  }
  const actorZone = state.match.navigation.entities[activeCharId]?.zoneId ?? activeChar.zoneId;
  const objectiveId =
    command.objectiveId ??
    Object.values(state.match.mission.objectiveTokens ?? {}).find(
      (t) => !t.taken && t.zoneId === actorZone,
    )?.id;
  if (objectiveId === undefined || objectiveId.length === 0) {
    return {
      ok: false,
      state,
      errorCode: "INVALID_OBJECTIVE",
      message: `Não há token de objetivo disponível na zona ${actorZone}.`,
    };
  }
  const missionRes = applyMissionCommand(
    state.match.missionDefinition,
    syncMissionSurvivors(state.match.mission, state.match, state.spawnTokens),
    { type: "TAKE_OBJECTIVE", survivorId: activeCharId, objectiveId },
  );
  if (!missionRes.ok) {
    return {
      ok: false,
      state,
      errorCode: missionRes.errorCode ?? "INVALID_OBJECTIVE",
      message: missionRes.errorMessage ?? "Não foi possível coletar o objetivo.",
    };
  }
  return finalizeObjectivePickup({ state, ctx, actorZone, objectiveId, missionRes });
}
