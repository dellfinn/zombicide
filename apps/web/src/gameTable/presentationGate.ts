import type { SoloMatchState } from "../../../../packages/engine/singleplayer/index.ts";
import type { RoundPresentationItem } from "../visual/studio/RoundEventPresentation.tsx";
import type { ActiveDiceRoll } from "./helpers.ts";

export interface PresentationGateInput {
  readonly diceRoll: ActiveDiceRoll | null;
  readonly presentationQueue: readonly RoundPresentationItem[];
  readonly revealedPresentationItemId: string | null;
}

export interface PresentationGateState {
  /** Verdadeiro quando existe fila pendente, mas aguardando o fechamento do dialog de dados. */
  readonly isDeferredByDiceDialog: boolean;
  /** Verdadeiro somente quando o componente RoundEventPresentation deve ser montado e avançar. */
  readonly shouldRenderPresentation: boolean;
  /** Item ativo para foco de câmera e efeitos (null enquanto o dialog de dados está aberto). */
  readonly activePresentationItem: RoundPresentationItem | null;
  /** ID do item de spawn/necromante cujo timer de reveal deve rodar agora (null se adiado). */
  readonly activeSpawnRevealId: string | null;
  /** Verdadeiro somente quando a cabeça da fila já revelou (sempre false enquanto adiado). */
  readonly isHeadSpawnRevealed: boolean;
}

/**
 * Garante que a apresentação de spawns/eventos de rodada não comece (nem revele
 * miniaturas, nem mova a câmera, nem toque áudio de horda) enquanto houver um
 * dialog de rolagem de dados aberto na tela.
 */
export function resolvePresentationGate(input: PresentationGateInput): PresentationGateState {
  const { diceRoll, presentationQueue, revealedPresentationItemId } = input;
  const hasQueue = presentationQueue.length > 0;
  const isDeferredByDiceDialog = hasQueue && diceRoll !== null;

  if (!hasQueue || isDeferredByDiceDialog) {
    return {
      isDeferredByDiceDialog,
      shouldRenderPresentation: false,
      activePresentationItem: null,
      activeSpawnRevealId: null,
      isHeadSpawnRevealed: false,
    };
  }

  const head = presentationQueue[0] ?? null;
  const activeSpawnRevealId =
    head !== null && (head.kind === "spawn_card" || head.kind === "necromancer") ? head.id : null;
  const isHeadSpawnRevealed =
    activeSpawnRevealId !== null && revealedPresentationItemId === activeSpawnRevealId;

  return {
    isDeferredByDiceDialog: false,
    shouldRenderPresentation: head !== null,
    activePresentationItem: head,
    activeSpawnRevealId,
    isHeadSpawnRevealed,
  };
}

/**
 * Retorna verdadeiro se existir qualquer decisão de regra pendente no estado da engine
 * (busca com inventário cheio, escolha de remoção de Spawn do Necromante ou escolha de habilidade).
 */
export function hasPendingRulesDecision(state: SoloMatchState): boolean {
  if (state.match.mission.status !== "in_progress") return false;
  if (state.pendingSearchLoot !== null && state.pendingSearchLoot !== undefined) return true;
  if (
    state.pendingExtraActivationWounds !== null &&
    state.pendingExtraActivationWounds !== undefined
  ) {
    return true;
  }
  if (
    state.pendingNecromancerKillRewards.length > 0 &&
    state.spawnTokens.some((token) => token.active)
  ) {
    return true;
  }
  for (const participant of state.match.participants) {
    const char = state.match.characters[participant.characterId];
    if (char !== undefined && char.health > 0 && (char.pendingSkillChoices?.length ?? 0) > 0) {
      return true;
    }
  }
  return false;
}

export interface TableDialogGateInput {
  readonly diceRoll: ActiveDiceRoll | null;
  readonly presentationQueueLength: number;
  readonly isTradeModalOpen?: boolean;
  readonly hasPendingRulesDecision?: boolean;
  readonly hasPendingWoundAllocation?: boolean;
}

/**
 * Retorna verdadeiro enquanto houver qualquer diálogo/apresentação ativo na mesa
 * (rolagem de dados, apresentação de spawns/eventos de rodada, modal de troca, decisão de regra
 * ou distribuição de ferimentos).
 */
export function hasBlockingTableDialog(input: TableDialogGateInput): boolean {
  return (
    input.diceRoll !== null ||
    input.presentationQueueLength > 0 ||
    input.isTradeModalOpen === true ||
    input.hasPendingRulesDecision === true ||
    input.hasPendingWoundAllocation === true
  );
}

export interface AutoEndTurnDeferInput {
  readonly opensDiceDialog: boolean;
  readonly hasPendingPresentation: boolean;
  readonly isTradeModalOpen?: boolean;
  readonly hasPendingRulesDecision?: boolean;
  readonly hasPendingWoundAllocation?: boolean;
}

/**
 * Indica se o fim de turno automático deve ser adiado porque o comando recém-executado
 * abriu ou mantém um diálogo/apresentação na tela (ex.: rolagem de dados ao abrir porta
 * ou atacar, cartas de spawn pendentes, modais de decisão de regra ou distribuição de ferimentos).
 */
export function shouldDeferAutoEndTurn(input: AutoEndTurnDeferInput): boolean {
  return (
    input.opensDiceDialog ||
    input.hasPendingPresentation ||
    input.isTradeModalOpen === true ||
    input.hasPendingRulesDecision === true ||
    input.hasPendingWoundAllocation === true
  );
}
