import type { CharacterState } from "../../characters/index.ts";
import { resolveArmorSave } from "../../combat/index.ts";
import type { EnemyState, resolveZombiesPhase } from "../../enemies/index.ts";
import type { InventoryState } from "../../inventory/index.ts";
import { handleSurvivorDeaths } from "../solo/stateSync.ts";
import { getArmorAndShieldInfo } from "../solo/weapons.ts";
import type { SoloEnemyAttackRecord, SoloMatchState } from "../types.ts";
import {
  getEnemyTypeLabelPt,
  nextEventId,
  type DebugEnemyMoveRecord,
  type DebugSimulationEvent,
} from "./types.ts";

export { applyPostActivationMissionEffects } from "./zombieActivationMission.ts";

export type ZombiePhaseResult = ReturnType<typeof resolveZombiesPhase>;

function formatArmorNote(
  saveRes: ReturnType<typeof resolveArmorSave>,
  rolls: readonly number[],
): string {
  if (saveRes.armorIgnored) return "ignora armadura";
  if (saveRes.targetUsed === null) return "sem armadura";
  return `armadura ${saveRes.targetUsed}+ [${rolls.join(", ")}]${saveRes.woundsPrevented > 0 ? " BLOQUEOU!" : ""}`;
}

function applyAttackDeathIfNeeded(
  prevSnapshot: Readonly<Record<string, CharacterState>>,
  workingCharacters: Record<string, CharacterState>,
  inventories: Readonly<Record<string, InventoryState>>,
  equipmentDeck: SoloMatchState["match"]["equipmentDeck"],
  atk: ZombiePhaseResult["attacks"][number],
  enemyType: string,
  survivorName: string,
  events: DebugSimulationEvent[],
) {
  const deaths = handleSurvivorDeaths({
    prevCharacters: prevSnapshot,
    nextCharacters: workingCharacters,
    inventories,
    equipmentDeck,
  });
  for (const deadId of deaths.newlyDeadIds) {
    events.push({
      id: nextEventId("death"),
      category: "death",
      title: `${survivorName} morreu!`,
      detail: `Eliminado por ${getEnemyTypeLabelPt(enemyType)} (${atk.enemyId}) na zona ${atk.zoneId}. Inventário descartado.`,
      zoneId: atk.zoneId,
      survivorId: deadId,
      enemyId: atk.enemyId,
    });
  }
  return deaths;
}

function buildZombieAttackRecord(
  atk: ZombiePhaseResult["attacks"][number],
  saveRes: ReturnType<typeof resolveArmorSave>,
  rolls: readonly number[],
  remainingHealth: number,
): SoloEnemyAttackRecord {
  return {
    enemyId: atk.enemyId,
    targetSurvivorId: atk.targetSurvivorId,
    zoneId: atk.zoneId,
    damageApplied: saveRes.woundsTaken,
    remainingHealth,
    armorRolls: rolls,
    armorThreshold: saveRes.targetUsed,
    blockedByArmor: saveRes.woundsPrevented > 0 && saveRes.woundsTaken === 0,
    armorIgnored: saveRes.armorIgnored,
    armorSave: saveRes,
  };
}

function pushZombieAttackEvent(
  events: DebugSimulationEvent[],
  atk: ZombiePhaseResult["attacks"][number],
  enemyType: string,
  survivorName: string,
  saveRes: ReturnType<typeof resolveArmorSave>,
  rolls: readonly number[],
  remainingHealth: number,
  maxHealth: number,
): void {
  events.push({
    id: nextEventId("atk"),
    category: "attack",
    title: `${getEnemyTypeLabelPt(enemyType)} atacou ${survivorName}`,
    detail: `Zona ${atk.zoneId} · Dano: ${saveRes.woundsTaken} (${formatArmorNote(saveRes, rolls)}) · HP restante: ${remainingHealth}/${maxHealth}`,
    zoneId: atk.zoneId,
    enemyId: atk.enemyId,
    survivorId: atk.targetSurvivorId,
  });
}

function computeZombieArmorSave(
  targetChar: CharacterState,
  atk: ZombiePhaseResult["attacks"][number],
  inventories: Readonly<Record<string, InventoryState>>,
  equipmentDeck: SoloMatchState["match"]["equipmentDeck"],
  rngNext: () => number,
) {
  const armorInfo = getArmorAndShieldInfo(
    inventories[atk.targetSurvivorId],
    equipmentDeck.definitions,
    targetChar,
  );
  return resolveArmorSave({
    wounds: atk.damage,
    armorTarget: armorInfo.armorTarget,
    shieldTarget: armorInfo.shieldTarget,
    hasShield: armorInfo.hasShield,
    ignoresArmor: atk.ignoresArmor,
    ironHideBonus: armorInfo.ironHideBonus,
    rng: rngNext,
  });
}

interface SingleAttackParams {
  readonly state: SoloMatchState;
  readonly atk: ZombiePhaseResult["attacks"][number];
  readonly enemyType: string;
  readonly rngNext: () => number;
  readonly workingCharacters: Record<string, CharacterState>;
  readonly inventories: Readonly<Record<string, InventoryState>>;
  readonly equipmentDeck: SoloMatchState["match"]["equipmentDeck"];
  readonly events: DebugSimulationEvent[];
}

function resolveSingleZombieAttack(p: SingleAttackParams) {
  const { state, atk, enemyType, rngNext, workingCharacters, inventories, equipmentDeck, events } =
    p;
  const targetChar = workingCharacters[atk.targetSurvivorId];
  const saveRes = computeZombieArmorSave(targetChar, atk, inventories, equipmentDeck, rngNext);
  const prevSnapshot = { ...workingCharacters };
  const remainingHealth = Math.max(0, targetChar.health - saveRes.woundsTaken);
  workingCharacters[atk.targetSurvivorId] = { ...targetChar, health: remainingHealth };
  const survivorName =
    state.match.characterDefinitions[atk.targetSurvivorId]?.name ?? atk.targetSurvivorId;
  const rolls = [...saveRes.initialRolls, ...saveRes.rerollRolls];
  pushZombieAttackEvent(
    events,
    atk,
    enemyType,
    survivorName,
    saveRes,
    rolls,
    remainingHealth,
    targetChar.maxHealth,
  );
  const deaths =
    remainingHealth <= 0
      ? applyAttackDeathIfNeeded(
          prevSnapshot,
          workingCharacters,
          inventories,
          equipmentDeck,
          atk,
          enemyType,
          survivorName,
          events,
        )
      : { inventories, equipmentDeck, newlyDeadIds: [] as string[] };
  return {
    inventories: deaths.inventories,
    equipmentDeck: deaths.equipmentDeck,
    deadIds: deaths.newlyDeadIds,
    record: buildZombieAttackRecord(atk, saveRes, rolls, remainingHealth),
  };
}

export function processZombieAttacks(
  state: SoloMatchState,
  phaseRes: ZombiePhaseResult,
  livingEnemyRecord: Readonly<Record<string, EnemyState>>,
  rngNext: () => number,
  workingCharacters: Record<string, CharacterState>,
  events: DebugSimulationEvent[],
) {
  let inventories: Readonly<Record<string, InventoryState>> = { ...state.match.inventories };
  let equipmentDeck = state.match.equipmentDeck;
  const enemyAttacks: SoloEnemyAttackRecord[] = [];
  const newlyDeadSurvivorIds: string[] = [];

  for (const atk of phaseRes.attacks) {
    const targetChar = workingCharacters[atk.targetSurvivorId];
    if (targetChar === undefined || targetChar.health <= 0) continue;
    const res = resolveSingleZombieAttack({
      state,
      atk,
      enemyType: livingEnemyRecord[atk.enemyId]?.typeId ?? "walker",
      rngNext,
      workingCharacters,
      inventories,
      equipmentDeck,
      events,
    });
    inventories = res.inventories;
    equipmentDeck = res.equipmentDeck;
    enemyAttacks.push(res.record);
    newlyDeadSurvivorIds.push(...res.deadIds);
  }
  return { inventories, equipmentDeck, enemyAttacks, newlyDeadSurvivorIds };
}

export function collectMovesAndSplits(
  phaseRes: ZombiePhaseResult,
  livingEnemyRecord: Readonly<Record<string, EnemyState>>,
  events: DebugSimulationEvent[],
): { readonly enemyMoves: DebugEnemyMoveRecord[]; readonly extinguishedLights: string[] } {
  const enemyMoves: DebugEnemyMoveRecord[] = phaseRes.moves.map((mv) => {
    const typeId =
      phaseRes.state.enemies[mv.enemyId]?.typeId ??
      livingEnemyRecord[mv.enemyId]?.typeId ??
      "walker";
    const step: DebugEnemyMoveRecord["step"] =
      mv.step === "runner_second_action" ? "runner_second_action" : "first_action";
    events.push({
      id: nextEventId("zmove"),
      category: "move",
      title: `${getEnemyTypeLabelPt(typeId)} andou (${mv.fromZoneId} → ${mv.toZoneId})`,
      detail: `${mv.enemyId} · ${step === "runner_second_action" ? "2ª ação de Corredor" : "Movimento normal"}`,
      fromZoneId: mv.fromZoneId,
      toZoneId: mv.toZoneId,
      zoneId: mv.toZoneId,
      enemyId: mv.enemyId,
    });
    return { enemyId: mv.enemyId, typeId, fromZoneId: mv.fromZoneId, toZoneId: mv.toZoneId, step };
  });

  for (const sp of phaseRes.splits) {
    events.push({
      id: nextEventId("split"),
      category: "spawn",
      title: `Splitting na zona ${sp.fromZoneId}`,
      detail: `${getEnemyTypeLabelPt(sp.typeId)} dividiu-se em ${sp.targetZones.join(", ")} (+${sp.addedEnemyIds.length} miniatura(s))`,
      zoneId: sp.fromZoneId,
    });
  }

  const extinguishedLights: string[] = [];
  for (const ev of phaseRes.events) {
    if (ev.type === "LIGHT_EXTINGUISHED" && !extinguishedLights.includes(ev.zoneId)) {
      extinguishedLights.push(ev.zoneId);
    }
  }
  return { enemyMoves, extinguishedLights };
}
