import type { AssembledBoardResult } from '../../../../../../packages/engine/board/types.ts'
import type { NavigationState } from '../../../../../../packages/engine/navigation/types.ts'
import type { MatchBoardSnapshot } from '../../../../../../packages/engine/scenarios/types.ts'
import { DEFAULT_FLOOR_MANIFEST } from './catalog.ts'
import { resolveBoardFloorPlan } from './resolver.ts'
import type {
  BoardFloorPlan,
  FloorRenderMode,
  FloorTextureManifest,
} from './types.ts'

/** Modo padrão de renderização do piso na mesa 3D do jogo. */
export const DEFAULT_GAME_FLOOR_RENDER_MODE: FloorRenderMode = 'modular-pbr'

export interface MatchFloorSource {
  readonly scenarioId: string
  readonly board: Pick<
    MatchBoardSnapshot,
    'zonesLayout' | 'crossTileConnectionsCount' | 'mismatches'
  >
  readonly navigation: Pick<NavigationState, 'graph'>
}

/**
 * Converte o snapshot do tabuleiro de uma partida jogável (`PlayableMatchState`)
 * em `AssembledBoardResult` consumível pelo `resolveBoardFloorPlan` e `validateFloorPlan`.
 */
export function buildAssembledBoardFromMatch(
  match: MatchFloorSource,
): AssembledBoardResult {
  return {
    graph: match.navigation.graph,
    zonesLayout: match.board.zonesLayout,
    crossTileConnectionsCount: match.board.crossTileConnectionsCount,
    mismatches: match.board.mismatches,
  }
}

/**
 * Resolve o `BoardFloorPlan` determinístico para uma partida ativa do jogo.
 */
export function resolveMatchFloorPlan(
  match: MatchFloorSource,
  manifest: FloorTextureManifest = DEFAULT_FLOOR_MANIFEST,
  seedOffset = 0,
): BoardFloorPlan {
  return resolveBoardFloorPlan({
    missionId: match.scenarioId,
    assembledBoard: buildAssembledBoardFromMatch(match),
    manifest,
    seedOffset,
  })
}
