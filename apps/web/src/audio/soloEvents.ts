import {
  DEFAULT_ITEM_DEFINITIONS,
  type PlayableMatchState,
} from "../../../../packages/engine/scenarios/index.ts";
import type {
  SoloCommand,
  SoloCommandResult,
} from "../../../../packages/engine/singleplayer/index.ts";
import type { AudioEvent, WeaponCue } from "./events.ts";

function weaponCue(id: string, category: string | undefined, maxRange: number): WeaponCue {
  if (category === "spell") return "magic";
  if (category === "weapon") {
    switch (id) {
      case "short-sword":
      case "great-sword":
        return "sword";
      case "battle-axe":
      case "axe":
      case "hammer":
        return "axe";
      case "dagger":
        return "dagger";
      case "longbow":
      case "short-bow":
        return "bow";
      case "crossbow":
        return "crossbow";
      default:
        break;
    }
  }
  return maxRange > 0 ? "ranged" : "melee";
}

export interface SoloAudioOptions {
  readonly deferSpawnHorde?: boolean;
}

export function createAudioRevisionGate() {
  let matchId: string | undefined;
  let lastRevision = -1;
  return (
    before: PlayableMatchState,
    command: SoloCommand,
    result: SoloCommandResult,
    options?: SoloAudioOptions,
  ): AudioEvent[] => {
    if (
      !result.ok ||
      result.state.match.matchId !== before.matchId ||
      result.state.match.revision <= before.revision
    ) {
      return [];
    }
    if (matchId !== before.matchId) {
      matchId = before.matchId;
      lastRevision = -1;
    }
    if (result.state.match.revision <= lastRevision) return [];
    lastRevision = result.state.match.revision;
    return audioForSoloResult(before, command, result, options);
  };
}

function appendSearchAudio(
  before: PlayableMatchState,
  result: SoloCommandResult,
  events: AudioEvent[],
): void {
  events.push({ type: "search" });
  const characterId = before.participants.find(
    (participant) => participant.playerId === before.activePlayerId,
  )?.characterId;
  if (characterId === undefined || characterId.length === 0) return;
  const previousInventory = before.inventories[characterId];
  const nextInventory = result.state.match.inventories[characterId];
  if (previousInventory === undefined || nextInventory === undefined) return;
  const items = (inventory: typeof previousInventory) => [
    ...inventory.hands,
    ...inventory.backpack,
    ...(inventory.armor ? [inventory.armor] : []),
  ];
  const previousIds = new Set(items(previousInventory).map((item) => item.instanceId));
  if (items(nextInventory).some((item) => !previousIds.has(item.instanceId))) {
    events.push({ type: "equipment" });
  }
}

function appendAttackAudio(
  before: PlayableMatchState,
  result: SoloCommandResult,
  events: AudioEvent[],
): void {
  const combat = result.combat;
  if (!combat) return;
  const weapon =
    before.equipmentDeck.definitions[combat.weaponId] ?? DEFAULT_ITEM_DEFINITIONS[combat.weaponId];
  const enemy = before.enemies.find((item) => item.id === combat.targetEnemyId);
  if ((weapon !== undefined || combat.weaponId === "unarmed-strike") && enemy !== undefined) {
    events.push({
      type: "attack",
      weapon: weaponCue(combat.weaponId, weapon?.category, Number(weapon?.metadata?.rangeMax ?? 0)),
      damage: combat.totalDamage,
      defeated: combat.enemyDefeated,
      enemy: enemy.typeId,
      xp: combat.xpGained,
      levelUp:
        before.characters[combat.attackerId]?.dangerLevel !==
        result.state.match.characters[combat.attackerId]?.dangerLevel,
    });
  }
}

function appendRoundAudio(
  before: PlayableMatchState,
  result: SoloCommandResult,
  events: AudioEvent[],
  deferSpawnHorde: boolean,
): void {
  const round = result.roundResolution;
  if (!round) return;
  if (round.activatedEnemyCount > 0) {
    events.push({
      type: "horde",
      enemies: before.enemies.filter((enemy) => enemy.health > 0).map((enemy) => enemy.typeId),
    });
  }
  for (const attack of round.enemyAttacks) {
    if (attack.damageApplied > 0) {
      events.push({ type: "injury" });
      if (attack.remainingHealth <= 0) events.push({ type: "survivorDeath" });
    }
  }
  if (!deferSpawnHorde && round.spawnedEnemies.length > 0) {
    events.push({
      type: "horde",
      enemies: round.spawnedEnemies.map((enemy) => enemy.typeId),
    });
  }
}

export function audioForSoloResult(
  before: PlayableMatchState,
  command: SoloCommand,
  result: SoloCommandResult,
  options?: SoloAudioOptions,
): AudioEvent[] {
  if (!result.ok) return [];
  const deferSpawnHorde = options?.deferSpawnHorde === true;
  const events: AudioEvent[] = [];
  if (command.type === "move") events.push({ type: "move" });
  if (command.type === "open_door") {
    events.push({ type: "door" });
    if (!deferSpawnHorde && result.doorAttempt && result.doorAttempt.spawnedEnemies.length > 0) {
      events.push({
        type: "horde",
        enemies: result.doorAttempt.spawnedEnemies.map((enemy) => enemy.typeId),
      });
    }
  }
  if (command.type === "search") appendSearchAudio(before, result, events);
  if (command.type === "end_turn") events.push({ type: "turn" });
  if (command.type === "equip" || command.type === "unequip" || command.type === "discard") {
    events.push({ type: "equipment" });
  }
  if (
    command.type === "interact" &&
    result.state.match.mission.activeBeaconZones.some(
      (zone) => !before.mission.activeBeaconZones.includes(zone),
    )
  ) {
    events.push({ type: "objective" });
  }
  if (command.type === "attack") appendAttackAudio(before, result, events);
  if (command.type !== "attack") {
    const anyLeveledUp = Object.entries(result.state.match.characters).some(
      ([charId, afterChar]) =>
        before.characters[charId] !== undefined &&
        before.characters[charId].dangerLevel !== afterChar.dangerLevel,
    );
    if (anyLeveledUp) {
      events.push({ type: "level" });
    }
  }
  appendRoundAudio(before, result, events, deferSpawnHorde);
  return events;
}
