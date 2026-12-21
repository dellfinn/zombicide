import type {
  DangerLevel,
  FormattedDangerLevel,
  HudEventCategory,
  HudMatchPhase,
  MissionStatus,
} from "../types.ts";

export type CommandRejectionExplainer = (code: string | undefined, fallback?: string) => string;

/**
 * Tabela espelhada exatamente de `packages/engine/view/projection.ts` (`explainCommandRejection`)
 * para funcionar tanto no bundle Vite quanto em testes Node 26 sem violar `TS5097` no `tsconfig.json` do `@vigilia/web`.
 * O integrador também pode injetar `explainCommandRejection` diretamente via parâmetro `explainRejection`.
 */
export const DEFAULT_REJECTION_MESSAGES: Readonly<Record<string, string>> = {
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

export const DANGER_LEVEL_MAP: Readonly<Record<DangerLevel, FormattedDangerLevel>> = {
  blue: { level: "blue", label: "Azul", badgeClass: "blue" },
  yellow: { level: "yellow", label: "Amarelo", badgeClass: "yellow" },
  orange: { level: "orange", label: "Laranja", badgeClass: "orange" },
  red: { level: "red", label: "Vermelho", badgeClass: "red" },
};

export const PHASE_LABELS: Readonly<Record<HudMatchPhase, string>> = {
  players: "Fase dos Jogadores",
  enemies: "Fase dos Inimigos",
  spawn: "Fase de Surgimento",
  ended: "Partida Encerrada",
};

export const MISSION_STATUS_LABELS: Readonly<Record<MissionStatus, string>> = {
  in_progress: "Em andamento",
  victory: "Vitória",
  defeat: "Derrota",
};

export const EVENT_CATEGORY_LABELS: Readonly<Record<HudEventCategory, string>> = {
  system: "Sistema",
  action: "Ação",
  combat: "Combate",
  mission: "Missão",
  rejection: "Recusa",
};

export const ENEMY_TYPE_LABELS: Readonly<Record<string, string>> = {
  walker: "Lerdo",
  runner: "Corredor",
  fatty: "Balofo",
  abomination: "Abominação",
  necromancer: "Necromante",
};

export function normalizeSearchText(value: string): string {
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
