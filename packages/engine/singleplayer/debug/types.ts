import type { DangerLevel } from "../../characters/index.ts";
import type { ZoneId } from "../../navigation/index.ts";
import type { ScenarioKey } from "../../scenarios/index.ts";
import type { ZombieSpawnCard } from "../../spawning/index.ts";
import type {
  SoloDifficulty,
  SoloEnemyAttackRecord,
  SoloMatchState,
  SoloSpawnedEnemySummary,
} from "../types.ts";

export type DebugScenarioPresetId =
  | "standard"
  | "zombie_attack_lethal"
  | "zombie_movement_and_split"
  | "double_spawn_chain"
  | "extra_activation"
  | "necromancer_spawn"
  | "building_reveal"
  | "combat_and_levelup";

export interface DebugScenarioPresetMeta {
  readonly id: DebugScenarioPresetId;
  readonly label: string;
  readonly description: string;
  readonly focusTag: string;
}

export const DEBUG_SCENARIO_PRESETS: readonly DebugScenarioPresetMeta[] = [
  {
    id: "standard",
    label: "Partida Padrão",
    description: "Cenário inicial limpo para explorar o gameplay loop completo.",
    focusTag: "Loop Completo",
  },
  {
    id: "zombie_attack_lethal",
    label: "Ataque Letal & Morte",
    description:
      "Sobrevivente com 1 HP na mesma zona de uma Abominação (ignora armadura) e Lerdos.",
    focusTag: "Ataque / Morte",
  },
  {
    id: "zombie_movement_and_split",
    label: "Movimento & Splitting",
    description:
      "Lerdos, Corredores e Balofos a 1–2 zonas de distância com ruído para validar caminho e 2ª ação.",
    focusTag: "Movimento IA",
  },
  {
    id: "double_spawn_chain",
    label: "Double Spawn Encadeado",
    description:
      "Empilha Z47 + Z48 (Entrada em dobro) e cartas padrão no topo do baralho de spawn.",
    focusTag: "Cartas / Spawn",
  },
  {
    id: "extra_activation",
    label: "Ativação Extra (Amarelo)",
    description: "Sobrevivente no nível Amarelo (7 XP) com Z37 no topo e Lerdos já no tabuleiro.",
    focusTag: "Extra Activation",
  },
  {
    id: "necromancer_spawn",
    label: "Spawn de Necromante",
    description:
      "Empilha Z41 (Necromante) no topo do baralho para testar token extra e carta imediata.",
    focusTag: "Necromante",
  },
  {
    id: "building_reveal",
    label: "Porta & Spawn de Prédio",
    description: "Herói adjacente a uma porta fechada com arma corpo a corpo pronta para abrir.",
    focusTag: "Porta / Prédio",
  },
  {
    id: "combat_and_levelup",
    label: "Combate & Level Up",
    description: "Herói com 6 XP (a 1 abate do nível Amarelo) diante de zumbis no alcance.",
    focusTag: "Combate / XP",
  },
];

export type DebugEventCategory =
  | "attack"
  | "move"
  | "spawn"
  | "card"
  | "death"
  | "phase"
  | "sandbox"
  | "action";

export interface DebugSimulationEvent {
  readonly id: string;
  readonly category: DebugEventCategory;
  readonly title: string;
  readonly detail: string;
  readonly zoneId?: ZoneId;
  readonly fromZoneId?: ZoneId;
  readonly toZoneId?: ZoneId;
  readonly cardId?: string;
  readonly enemyId?: string;
  readonly survivorId?: string;
}

export interface DebugDrawnCardView {
  readonly card: ZombieSpawnCard;
  readonly zoneId: ZoneId;
  readonly dangerLevel: DangerLevel;
  readonly wrapAroundPass: boolean;
  readonly reshuffledBeforeDraw: boolean;
  readonly effectSummary: string;
  readonly spawnedCount: number;
  readonly spawnedEnemyIds?: readonly string[];
}

export interface DebugEnemyMoveRecord {
  readonly enemyId: string;
  readonly typeId: string;
  readonly fromZoneId: ZoneId;
  readonly toZoneId: ZoneId;
  readonly step: "first_action" | "runner_second_action" | "split";
}

export interface DebugStepSummary {
  readonly ok: boolean;
  readonly state: SoloMatchState;
  readonly message: string;
  readonly events: readonly DebugSimulationEvent[];
  readonly drawnCards: readonly DebugDrawnCardView[];
  readonly enemyMoves: readonly DebugEnemyMoveRecord[];
  readonly enemyAttacks: readonly SoloEnemyAttackRecord[];
  readonly spawnedEnemies: readonly SoloSpawnedEnemySummary[];
  readonly newlyDeadSurvivorIds: readonly string[];
  readonly extraActivations: readonly string[];
}

export interface DebugInvariantsReport {
  readonly poolValid: boolean;
  readonly poolViolations: readonly string[];
  readonly zombieDeckValid: boolean;
  readonly zombieDeckTotal: number;
  readonly zombieDeckExpected: number;
  readonly zombieDeckViolations: readonly string[];
  readonly inventoryValid: boolean;
  readonly highestDangerLevel: DangerLevel;
}

export interface CreateDebugPresetOptions {
  readonly scenarioId?: ScenarioKey;
  readonly difficulty?: SoloDifficulty;
  readonly seed?: number;
  readonly characterIds?: readonly string[];
}

const ENEMY_TYPE_LABELS: Readonly<Record<string, string>> = {
  walker: "Lerdo",
  runner: "Corredor",
  fatty: "Balofo",
  abomination: "Abominação",
  necromancer: "Necromante",
};

export function getEnemyTypeLabelPt(typeId: string): string {
  return ENEMY_TYPE_LABELS[typeId] ?? typeId;
}

export function formatZombieCardEffect(card: ZombieSpawnCard, dangerLevel: DangerLevel): string {
  const effect = card.levels[dangerLevel];
  switch (effect.kind) {
    case "none":
      if (card.category === "extra_activation") {
        return "Ativação extra (sem efeito no Azul)";
      }
      return "Nenhum zumbi";
    case "spawn":
      return `${effect.count}× ${getEnemyTypeLabelPt(effect.enemyTypeId)}`;
    case "extra_activation":
      return `Ativação extra: todos os ${getEnemyTypeLabelPt(effect.enemyTypeId)}s`;
    case "necromancer":
      return "Necromante + Token de Spawn + carta imediata";
    case "double_spawn":
      return "Entrada em dobro (2× cartas na próxima zona)";
    default:
      return "Nenhum zumbi";
  }
}

export function emptyResult(
  state: SoloMatchState,
  message: string,
  ok = true,
  events: readonly DebugSimulationEvent[] = [],
): DebugStepSummary {
  return {
    ok,
    state,
    message,
    events,
    drawnCards: [],
    enemyMoves: [],
    enemyAttacks: [],
    spawnedEnemies: [],
    newlyDeadSurvivorIds: [],
    extraActivations: [],
  };
}

let eventCounter = 0;
export function nextEventId(prefix: string): string {
  eventCounter += 1;
  return `${prefix}-${eventCounter}`;
}
