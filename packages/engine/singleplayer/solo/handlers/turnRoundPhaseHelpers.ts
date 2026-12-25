import type { CharacterState } from "../../../characters/index.ts";
import { resolveArmorSave } from "../../../combat/index.ts";
import { resolveZombiesPhase, type EnemyState } from "../../../enemies/index.ts";
import type { InventoryState } from "../../../inventory/index.ts";
import type { MissionState } from "../../../missions/index.ts";
import type { ZoneId } from "../../../navigation/index.ts";
import type { BoardSpawnToken, SpawnState, SpawnStepResult } from "../../../spawning/index.ts";
import type {
  SoloCommand,
  SoloEnemyAttackRecord,
  SoloEnemyMoveRecord,
  SoloMatchState,
} from "../../types.ts";
import {
  handleSurvivorDeaths,
  isSurvivorEscaped,
  mergePhaseSpawnTokensBack,
  syncSpawnStateFromPhase,
  toPhaseSpawnTokens,
} from "../stateSync.ts";
import { getArmorAndShieldInfo } from "../weapons.ts";

export interface RoundWorkingState {
  readonly characters: Record<string, CharacterState>;
  inventories: Readonly<Record<string, InventoryState>>;
  deck: SoloMatchState["match"]["equipmentDeck"];
  spawning: SpawnState;
  zombieDeck: SoloMatchState["zombieDeck"];
  spawnTokens: readonly BoardSpawnToken[];
  enemies: EnemyState[];
  readonly enemyAttacks: SoloEnemyAttackRecord[];
  readonly enemyMoves: SoloEnemyMoveRecord[];
  readonly extinguishedLights: ZoneId[];
  readonly escapedNecromancerIds: string[];
  totalSplits: number;
  totalActivatedCount: number;
  necromancerDefeatTriggered: boolean;
}

export function buildReserveByType(sp: SpawnState): Readonly<Record<string, number>> {
  return Object.fromEntries(Object.entries(sp.pools).map(([k, v]) => [k, v.available]));
}

export function buildSurvivorTargets(
  state: SoloMatchState,
  workingCharacters: Readonly<Record<string, CharacterState>>,
) {
  return Object.fromEntries(
    state.match.participants
      .filter((p) => !isSurvivorEscaped(state.match.mission, p.characterId))
      .map((p) => {
        const ch = workingCharacters[p.characterId];
        return [
          p.characterId,
          {
            id: p.characterId,
            zoneId:
              state.match.navigation.entities[p.characterId]?.zoneId ??
              ch.zoneId ??
              state.match.missionDefinition.startZoneId,
            health: ch.health,
            invisible:
              state.invisibleSurvivorIds.includes(p.characterId) || ch.rottenActive === true,
          },
        ];
      }),
  );
}

export function createRoundWorkingState(state: SoloMatchState): RoundWorkingState {
  return {
    characters: { ...state.match.characters },
    inventories: { ...state.match.inventories },
    deck: state.match.equipmentDeck,
    spawning: state.match.spawning,
    zombieDeck: state.zombieDeck,
    spawnTokens: state.spawnTokens,
    enemies: [...state.match.enemies],
    enemyAttacks: [],
    enemyMoves: [],
    extinguishedLights: [],
    escapedNecromancerIds: [],
    totalSplits: 0,
    totalActivatedCount: 0,
    necromancerDefeatTriggered: false,
  };
}

function resolveSinglePhaseAttack(
  working: RoundWorkingState,
  atk: ReturnType<typeof resolveZombiesPhase>["attacks"][number],
  targetChar: CharacterState,
  armorSaveModeBySurvivor: Extract<SoloCommand, { type: "end_turn" }>["armorSaveModeBySurvivor"],
  rngNext: () => number,
  extraActivation = false,
): void {
  const armorInfo = getArmorAndShieldInfo(
    working.inventories[atk.targetSurvivorId],
    working.deck.definitions,
    targetChar,
  );
  const saveRes = resolveArmorSave({
    wounds: atk.damage,
    armorTarget: armorInfo.armorTarget,
    shieldTarget: armorInfo.shieldTarget,
    hasShield: armorInfo.hasShield,
    mode: armorSaveModeBySurvivor?.[atk.targetSurvivorId],
    ignoresArmor: atk.ignoresArmor,
    ironHideBonus: armorInfo.ironHideBonus,
    rng: rngNext,
  });
  const prevSnapshot = { ...working.characters };
  const remainingHealth = Math.max(0, targetChar.health - saveRes.woundsTaken);
  working.characters[atk.targetSurvivorId] = { ...targetChar, health: remainingHealth };
  if (remainingHealth <= 0) {
    const deaths = handleSurvivorDeaths({
      prevCharacters: prevSnapshot,
      nextCharacters: working.characters,
      inventories: working.inventories,
      equipmentDeck: working.deck,
    });
    working.inventories = deaths.inventories;
    working.deck = deaths.equipmentDeck;
  }
  working.enemyAttacks.push({
    enemyId: atk.enemyId,
    targetSurvivorId: atk.targetSurvivorId,
    zoneId: atk.zoneId,
    damageApplied: saveRes.woundsTaken,
    remainingHealth,
    armorRolls: [...saveRes.initialRolls, ...saveRes.rerollRolls],
    armorThreshold: saveRes.targetUsed,
    blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
    armorIgnored: saveRes.armorIgnored,
    armorSave: saveRes,
    ...(extraActivation ? { extraActivation: true } : {}),
  });
}

export function applyPhaseAttacks(
  working: RoundWorkingState,
  attacks: ReturnType<typeof resolveZombiesPhase>["attacks"],
  armorSaveModeBySurvivor: Extract<SoloCommand, { type: "end_turn" }>["armorSaveModeBySurvivor"],
  rngNext: () => number,
  extraActivation = false,
): void {
  for (const atk of attacks) {
    const targetChar = working.characters[atk.targetSurvivorId];
    if (targetChar === undefined || targetChar.health <= 0) continue;
    resolveSinglePhaseAttack(
      working,
      atk,
      targetChar,
      armorSaveModeBySurvivor,
      rngNext,
      extraActivation,
    );
  }
}

export function applyZombiePhaseOutcome(
  working: RoundWorkingState,
  phaseRes: ReturnType<typeof resolveZombiesPhase>,
  fallbackTypeByEnemyId: Readonly<Record<string, EnemyState["typeId"]>>,
  fallbackType: EnemyState["typeId"],
  armorSaveModeBySurvivor: Extract<SoloCommand, { type: "end_turn" }>["armorSaveModeBySurvivor"],
  rngNext: () => number,
  extraActivation = false,
): void {
  working.totalActivatedCount += phaseRes.activatedEnemyIds.length;
  working.totalSplits += phaseRes.splits.length;
  applyPhaseAttacks(working, phaseRes.attacks, armorSaveModeBySurvivor, rngNext, extraActivation);
  for (const mv of phaseRes.moves) {
    const typeId =
      phaseRes.state.enemies[mv.enemyId]?.typeId ??
      fallbackTypeByEnemyId[mv.enemyId] ??
      fallbackType;
    working.enemyMoves.push({
      enemyId: mv.enemyId,
      typeId,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      step: mv.step === "runner_second_action" ? "runner_second_action" : "first_action",
      ...(extraActivation ? { extraActivation: true } : {}),
    });
  }
  for (const ev of phaseRes.events) {
    if (ev.type === "LIGHT_EXTINGUISHED" && !working.extinguishedLights.includes(ev.zoneId)) {
      working.extinguishedLights.push(ev.zoneId);
    }
  }
  for (const esc of phaseRes.escapedNecromancers) {
    working.escapedNecromancerIds.push(esc.enemyId);
  }
  if (phaseRes.defeatTriggered) working.necromancerDefeatTriggered = true;
  working.spawnTokens = mergePhaseSpawnTokensBack(working.spawnTokens, phaseRes.spawnTokens);
  working.spawning = syncSpawnStateFromPhase(
    working.spawning,
    phaseRes.reserveByType,
    phaseRes.nextSequenceByType,
    phaseRes.state.enemies,
  );
  working.enemies = Object.values(phaseRes.state.enemies);
}

function sliceRemainingWoundAllocation(
  woundAllocation: Readonly<Record<ZoneId, readonly string[]>> | undefined,
  executedAttacks: readonly SoloEnemyAttackRecord[],
): Readonly<Record<ZoneId, readonly string[]>> | undefined {
  if (woundAllocation === undefined) return undefined;
  const usedByZone = new Map<ZoneId, number>();
  for (const atk of executedAttacks) {
    usedByZone.set(atk.zoneId, (usedByZone.get(atk.zoneId) ?? 0) + 1);
  }
  if (usedByZone.size === 0) return woundAllocation;
  const next: Record<ZoneId, readonly string[]> = {};
  for (const [zoneId, order] of Object.entries(woundAllocation)) {
    const used = usedByZone.get(zoneId) ?? 0;
    const last = order.at(-1);
    if (used === 0 || order.length === 0) {
      next[zoneId] = order;
    } else if (used < order.length) {
      next[zoneId] = order.slice(used);
    } else if (last !== undefined) {
      next[zoneId] = [last];
    }
  }
  return next;
}

export function runExtraActivations(params: {
  readonly state: SoloMatchState;
  readonly command?: Pick<
    Extract<SoloCommand, { type: "end_turn" }>,
    "woundAllocation" | "tieBreakDirection" | "armorSaveModeBySurvivor"
  >;
  readonly working: RoundWorkingState;
  readonly nextMission: MissionState;
  readonly queue: readonly string[];
  readonly rngNext: () => number;
  readonly graphOverride?: SoloMatchState["match"]["navigation"]["graph"];
  readonly noiseByZoneOverride?: Readonly<Record<ZoneId, number>>;
}): readonly string[] {
  const {
    state,
    command,
    working,
    nextMission,
    queue,
    rngNext,
    graphOverride,
    noiseByZoneOverride,
  } = params;
  const resolved: string[] = [];
  for (const extraType of queue) {
    const matching = working.enemies.filter((e) => e.health > 0 && e.typeId === extraType);
    if (matching.length === 0) continue;
    resolved.push(extraType);
    const livingRecord = Object.fromEntries(
      working.enemies.filter((e) => e.health > 0).map((e) => [e.id, e]),
    );
    const remainingWoundAllocation = sliceRemainingWoundAllocation(
      command?.woundAllocation,
      working.enemyAttacks,
    );
    const extraRes = resolveZombiesPhase({
      graph: graphOverride ?? state.match.navigation.graph,
      definitions: state.match.enemyDefinitions,
      enemies: livingRecord,
      survivors: buildSurvivorTargets(state, working.characters),
      litZones: nextMission.litZones,
      noiseByZone: noiseByZoneOverride ?? state.match.noiseByZone ?? {},
      spawnZones: working.spawnTokens.filter((t) => t.active).map((t) => t.zoneId),
      spawnTokens: toPhaseSpawnTokens(working.spawnTokens),
      reserveByType: buildReserveByType(working.spawning),
      nextSequenceByType: working.spawning.nextSequenceByType,
      woundAllocation: remainingWoundAllocation,
      tieBreakDirection: command?.tieBreakDirection,
      survivorCount: state.match.participants.length,
      filterTypeId: extraType,
      skipCabals: true,
    });
    const typeMap = Object.fromEntries(working.enemies.map((e) => [e.id, e.typeId]));
    applyZombiePhaseOutcome(
      working,
      extraRes,
      typeMap,
      extraType,
      command?.armorSaveModeBySurvivor,
      rngNext,
      true,
    );
  }
  return resolved;
}

export function buildDrawnSpawnCards(spawnStepRes: SpawnStepResult) {
  const spawnedIdsByCardZone = new Map<string, string[]>();
  for (const ev of spawnStepRes.events) {
    if (ev.type === "ZOMBIES_SPAWNED") {
      const key = `${ev.cardId}@${ev.zoneId}`;
      spawnedIdsByCardZone.set(key, [...(spawnedIdsByCardZone.get(key) ?? []), ...ev.enemyIds]);
    } else if (ev.type === "NECROMANCER_SPAWNED") {
      const necroKey = `necromancer@${ev.zoneId}`;
      const extra =
        ev.immediateCardId !== undefined &&
        ev.immediateCardId !== null &&
        ev.immediateCardId.length > 0
          ? (spawnedIdsByCardZone.get(`${ev.immediateCardId}@${ev.zoneId}`) ?? [])
          : [];
      spawnedIdsByCardZone.set(necroKey, [
        ...(spawnedIdsByCardZone.get(necroKey) ?? []),
        ev.enemyId,
        ...extra,
      ]);
    }
  }
  return spawnStepRes.drawnCards.map((rec) => {
    const directIds = spawnedIdsByCardZone.get(`${rec.cardId}@${rec.zoneId}`) ?? [];
    const necroIds =
      rec.category === "necromancer"
        ? (spawnedIdsByCardZone.get(`necromancer@${rec.zoneId}`) ?? [])
        : [];
    return {
      cardId: rec.cardId,
      zoneId: rec.zoneId,
      wrapAroundPass: rec.wrapAroundPass,
      reshuffledBeforeDraw: rec.reshuffledBeforeDraw,
      spawnedEnemyIds: [...new Set([...directIds, ...necroIds])],
    };
  });
}
