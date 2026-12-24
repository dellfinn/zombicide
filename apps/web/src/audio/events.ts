import type { MissionStatus } from "../../../../packages/engine/missions/types";

type EnemyCue = "walker" | "runner" | "fatty" | "abomination" | "necromancer";
export type WeaponCue =
  | "melee"
  | "ranged"
  | "magic"
  | "sword"
  | "axe"
  | "dagger"
  | "bow"
  | "crossbow";
export type Cue =
  | EnemyCue
  | WeaponCue
  | "move"
  | "door"
  | "search"
  | "damage"
  | "injury"
  | "survivorDeath"
  | "equipment"
  | "xp"
  | "level"
  | "turn"
  | "objective";
export type AudioEvent =
  | {
      type:
        | "move"
        | "door"
        | "search"
        | "turn"
        | "objective"
        | "injury"
        | "survivorDeath"
        | "equipment"
        | "level";
    }
  | { type: "horde"; enemies: readonly string[] }
  | {
      type: "attack";
      weapon: WeaponCue;
      damage: number;
      defeated: boolean;
      enemy: string;
      xp: number;
      levelUp: boolean;
    };

function enemyCue(type: string): EnemyCue | undefined {
  switch (type) {
    case "walker":
    case "runner":
    case "fatty":
    case "abomination":
    case "necromancer":
      return type;
    default:
      return undefined;
  }
}

export function cuesForEvent(event: AudioEvent): Cue[] {
  if (event.type === "horde") {
    return [
      ...new Set(event.enemies.map(enemyCue).filter((cue): cue is EnemyCue => cue !== undefined)),
    ];
  }
  if (event.type === "attack") {
    const cues: Cue[] = [event.weapon];
    if (event.damage > 0) cues.push("damage");
    const enemy = enemyCue(event.enemy);
    if (event.defeated && enemy !== undefined) cues.push(enemy);
    if (event.xp > 0) cues.push("xp");
    if (event.levelUp) cues.push("level");
    return cues;
  }
  return [event.type];
}

const HIGH_PRIORITY_CUES = new Set<Cue>([
  "damage",
  "injury",
  "survivorDeath",
  "level",
  "objective",
]);
const LOW_PRIORITY_CUES = new Set<Cue>(["move", "turn", "equipment"]);

export function cuePriority(cue: Cue): number {
  if (HIGH_PRIORITY_CUES.has(cue)) return 3;
  if (LOW_PRIORITY_CUES.has(cue)) return 1;
  return 2;
}

export type Music =
  | "exploration"
  | "tension"
  | "combat"
  | "necromancy"
  | "abomination"
  | "critical"
  | "victory"
  | "defeat";
export function selectMusic(
  status: MissionStatus,
  enemies: number,
  critical: boolean,
  combat = false,
  enemyTypes: readonly string[] = [],
): Music {
  if (status === "victory") return "victory";
  if (status === "defeat") return "defeat";
  if (critical) return "critical";
  if (enemyTypes.includes("abomination")) return "abomination";
  if (enemyTypes.includes("necromancer")) return "necromancy";
  if (combat) return "combat";
  return enemies > 0 ? "tension" : "exploration";
}
