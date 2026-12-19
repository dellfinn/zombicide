import {
  DEFAULT_TILE_SIZE,
  computeBoardGridMetrics,
  quarterTurnToRadians,
  rotateLocalOffsetXZ,
  tileCoordToWorldCenter,
} from '../board/coordinates.ts'
import type { BoardTileData, QuarterTurn } from '../board/types.ts'
import type { EnvironmentAssetId } from '../assets/assetManifest.ts'
import type { EdgeAxis, EdgeMidpointResult, WorldVec3 } from './types.ts'

/**
 * Segmento de parede sólida em coordenadas UV normalizadas [0..1] relativas
 * à peça sem rotação (u = 0 oeste → 1 leste, v = 0 norte → 1 sul).
 *
 * Usar coordenadas normalizadas [0..1] garante resistência total a redimensionamento
 * (`tileSize`) e rotação (`0 | 90 | 180 | 270`).
 */
export type WallSegmentUV = readonly [u1: number, v1: number, u2: number, v2: number]

export type DoorWallOrientation = 'horizontal' | 'vertical'

export interface DoorAnchorUV {
  /** Posição normalizada X [0..1] na peça sem rotação. */
  readonly u: number
  /** Posição normalizada Z [0..1] na peça sem rotação. */
  readonly v: number
  /**
   * Orientação da parede onde a porta se encaixa na peça sem rotação:
   * - `'horizontal'`: parede corre Leste–Oeste (eixo X), porta com `rotationY = 0`.
   * - `'vertical'`: parede corre Norte–Sul (eixo Z), porta com `rotationY = Math.PI / 2`.
   */
  readonly orientation: DoorWallOrientation
}

export type PropPlacementUV = readonly [
  asset: EnvironmentAssetId,
  u: number,
  v: number,
  /** Escala base calibrada para `DEFAULT_TILE_SIZE = 5`; multiplica automaticamente por `tileSize / DEFAULT_TILE_SIZE`. */
  baseScale: number,
  yawDeg?: number,
]

export interface TileArchitectureSpec {
  readonly face: string
  readonly walls: readonly WallSegmentUV[]
  readonly doors: Readonly<Record<string, DoorAnchorUV>>
  readonly props: readonly PropPlacementUV[]
}

export interface ResolvedWallWorld {
  readonly localPosition: WorldVec3
  readonly localRotationY: number
  readonly length: number
  readonly scale: WorldVec3
}

export interface ResolvedDoorWorld extends EdgeMidpointResult {
  readonly scaleFactor: number
  readonly tileInstanceId: string
  readonly face: string
  readonly doorLocalId: string
}

export interface ResolvedPropWorld {
  readonly asset: EnvironmentAssetId
  readonly localPosition: WorldVec3
  readonly rotationY: number
  readonly scale: number
}

/** Comprimento nativo do modelo `previews/cenario/muralha.glb` ao longo de X. */
export const WALL_MODEL_NATIVE_LENGTH = 2.496
/** Altura base da parede calibrada para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_BASE_HEIGHT_SCALE = 0.39
/** Espessura base da parede calibrada para `DEFAULT_TILE_SIZE = 5`. */
export const WALL_BASE_THICKNESS_SCALE = 0.51
/** Meia-largura de vão reservado para o batente da porta em unidades UV (~0.14 de vão total). */
export const DOOR_OPENING_HALF_UV = 0.07

function r4(value: number): number {
  return Math.round(value * 10000) / 10000
}

/** Converte coordenadas legadas de miniatura 430×430 px para UV normalizado [0..1]. */
function px430(v: number): number {
  return r4(v / 430)
}

function w430(x1: number, z1: number, x2: number, z2: number): WallSegmentUV {
  return [px430(x1), px430(z1), px430(x2), px430(z2)]
}

/**
 * Arquitetura normalizada [0..1] de TODAS as 18 faces oficiais (`1R`–`9V`) de Zombicide: Black Plague,
 * verificadas diretamente contra `references/map/tiles/BP-tile-*.webp` e alinhadas às portas
 * definidas em `packages/engine/scenarios/tiles.ts`.
 *
 * Regras invariantes:
 * 1. Todas as coordenadas estão estritamente em [0, 1].
 * 2. Cada porta lógica (`d1`, `d2`) declarada em `TILE_DEFINITIONS` possui âncora exata
 *    sobre uma parede real separando rua e interior, com vão aberto entre os segmentos de parede.
 * 3. Todo o posicionamento e escala deriva de `tileSize` e `tile.orientation`, resistindo
 *    a qualquer resize de tabuleiro ou rotação de peça.
 */
export const TILE_ARCHITECTURE: Readonly<Record<string, TileArchitectureSpec>> = {
  // 1R: prédio SW (col 0, rows 1-2) + prédio NE/E (col 2, rows 0-1). Porta d1 (nw↔ne) na parede oeste do prédio NE.
  '1R': {
    face: '1R',
    walls: [
      // Prédio SW (col 0, rows 1-2)
      [0.024, 0.355, 0.355, 0.355],
      [0.024, 0.355, 0.024, 0.975],
      [0.355, 0.355, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      // Prédio NE (col 2, rows 0-1) — vão na parede oeste para porta d1 em (0.635, 0.22)
      [0.635, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.655],
      [0.635, 0.655, 0.975, 0.655],
      [0.635, 0.024, 0.635, 0.15],
      [0.635, 0.29, 0.635, 0.655],
      // Divisória interna do prédio NE com passagem aberta no meio
      [0.635, 0.355, 0.73, 0.355],
      [0.85, 0.355, 0.975, 0.355],
    ],
    doors: {
      d1: { u: 0.635, v: 0.22, orientation: 'vertical' },
    },
    props: [],
  },

  // 1V: rua na coluna oeste; catedral nas colunas centro+leste. Porta d1 (nw↔ne) no portal oeste da catedral.
  '1V': {
    face: '1V',
    walls: [
      w430(151, 9, 338, 9),
      w430(151, 9, 151, 158),
      w430(151, 219, 151, 419),
      w430(152, 419, 337, 419),
      w430(421, 95, 421, 209),
      w430(421, 209, 421, 335),
    ],
    doors: {
      d1: { u: px430(151), v: r4((158 + 219) / 2 / 430), orientation: 'vertical' },
    },
    props: [['mesa', px430(353), px430(214), 0.55, 90]],
  },

  // 2R: rua central vertical; prédio SW (col 0, rows 1-2) + prédio NE (col 2, rows 0-1). Porta d1 (sw↔se) na parede oeste do prédio NE.
  '2R': {
    face: '2R',
    walls: [
      w430(277, 7, 416, 7),
      w430(277, 8, 277, 172),
      w430(277, 238, 277, 280),
      w430(277, 280, 421, 280),
      w430(422, 10, 422, 141),
      w430(422, 155, 422, 280),
      w430(268, 157, 311, 157),
      w430(353, 157, 421, 157),
      w430(7, 155, 145, 155),
      w430(8, 155, 8, 275),
      w430(8, 282, 8, 417),
      w430(155, 163, 155, 269),
      w430(8, 282, 97, 282),
      w430(159, 285, 159, 417),
    ],
    doors: {
      d1: { u: px430(277), v: r4((172 + 238) / 2 / 430), orientation: 'vertical' },
    },
    props: [
      ['caixa', px430(393), px430(108), 0.56, -18],
      ['barril', px430(287), px430(255), 0.56, 0],
      ['barril', px430(350), px430(235), 0.49, 0],
    ],
  },

  // 2V: rua centro-norte; adega à esquerda (col 0, rows 0-1), cozinha no sul (cols 0-1, row 2), taverna à direita (col 2, rows 0-2).
  '2V': {
    face: '2V',
    walls: [
      // Adega esquerda (col 0, rows 0-1) — vão na parede leste para porta d2 em (0.355, 0.22)
      [0.024, 0.024, 0.355, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.355, 0.024, 0.355, 0.15],
      [0.355, 0.29, 0.355, 0.645],
      [0.024, 0.345, 0.14, 0.345],
      [0.24, 0.345, 0.355, 0.345],
      // Cozinha sul (cols 0-1, row 2)
      [0.024, 0.645, 0.14, 0.645],
      [0.24, 0.645, 0.64, 0.645],
      [0.024, 0.975, 0.64, 0.975],
      // Taverna direita (col 2, rows 0-2) — vão na parede oeste para porta d1 em (0.64, 0.46)
      [0.64, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.975],
      [0.64, 0.975, 0.975, 0.975],
      [0.64, 0.024, 0.64, 0.39],
      [0.64, 0.53, 0.64, 0.975],
    ],
    doors: {
      d1: { u: 0.64, v: 0.46, orientation: 'vertical' },
      d2: { u: 0.355, v: 0.22, orientation: 'vertical' },
    },
    props: [],
  },

  // 3R: rua central vertical; prédio oeste (col 0, rows 0-2) e prédio leste (col 2, rows 0-2). Porta d1 (ne↔se) na parede oeste do prédio leste.
  '3R': {
    face: '3R',
    walls: [
      // Prédio oeste
      [0.024, 0.024, 0.355, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.355, 0.024, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      [0.024, 0.355, 0.24, 0.355],
      // Prédio leste — vão para porta d1 em (0.645, 0.48)
      [0.645, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
      [0.645, 0.024, 0.645, 0.41],
      [0.645, 0.55, 0.645, 0.975],
      // Divisória interna do prédio leste com passagem aberta
      [0.645, 0.655, 0.77, 0.655],
      [0.88, 0.655, 0.975, 0.655],
    ],
    doors: {
      d1: { u: 0.645, v: 0.48, orientation: 'vertical' },
    },
    props: [],
  },

  // 3V: estábulo NW (col 0, rows 0-1) + prédio SE (col 2, rows 1-2). Porta d1 (sw↔se) na parede oeste do prédio SE.
  '3V': {
    face: '3V',
    walls: [
      // Estábulo NW
      [0.024, 0.024, 0.365, 0.024],
      [0.024, 0.024, 0.024, 0.645],
      [0.365, 0.024, 0.365, 0.645],
      [0.024, 0.645, 0.365, 0.645],
      [0.024, 0.355, 0.14, 0.355],
      [0.24, 0.355, 0.365, 0.355],
      // Prédio SE — vão para porta d1 em (0.635, 0.52)
      [0.635, 0.355, 0.975, 0.355],
      [0.975, 0.355, 0.975, 0.975],
      [0.635, 0.975, 0.975, 0.975],
      [0.635, 0.355, 0.635, 0.45],
      [0.635, 0.59, 0.635, 0.975],
      // Divisória interna do prédio SE com passagem aberta
      [0.635, 0.655, 0.76, 0.655],
      [0.87, 0.655, 0.975, 0.655],
    ],
    doors: {
      d1: { u: 0.635, v: 0.52, orientation: 'vertical' },
    },
    props: [],
  },

  // 4R: rua central vertical; prédio oeste (col 0, rows 0-2) e prédio leste (col 2, rows 0-2). Portas d1 e d2 na parede oeste do prédio leste.
  '4R': {
    face: '4R',
    walls: [
      // Prédio oeste
      [0.024, 0.024, 0.355, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.355, 0.024, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      [0.024, 0.355, 0.355, 0.355],
      // Prédio leste — vãos para d1 (0.64, 0.22) e d2 (0.64, 0.80)
      [0.64, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.975],
      [0.64, 0.975, 0.975, 0.975],
      [0.64, 0.024, 0.64, 0.15],
      [0.64, 0.29, 0.64, 0.73],
      [0.64, 0.87, 0.64, 0.975],
      // Divisória interna do prédio leste com passagem aberta
      [0.64, 0.655, 0.76, 0.655],
      [0.88, 0.655, 0.975, 0.655],
    ],
    doors: {
      d1: { u: 0.64, v: 0.22, orientation: 'vertical' },
      d2: { u: 0.64, v: 0.8, orientation: 'vertical' },
    },
    props: [],
  },

  // 4V: encruzilhada central com 4 prédios nos cantos. Porta d1 (nw↔ne) na parede oeste do prédio NE.
  '4V': {
    face: '4V',
    walls: [
      // Canto NW
      [0.024, 0.024, 0.355, 0.024],
      [0.024, 0.024, 0.024, 0.355],
      [0.355, 0.024, 0.355, 0.355],
      [0.024, 0.355, 0.355, 0.355],
      // Canto NE — vão para porta d1 em (0.645, 0.19)
      [0.645, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.355],
      [0.645, 0.355, 0.975, 0.355],
      [0.645, 0.024, 0.645, 0.12],
      [0.645, 0.26, 0.645, 0.355],
      // Canto SW
      [0.024, 0.645, 0.355, 0.645],
      [0.024, 0.645, 0.024, 0.975],
      [0.355, 0.645, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      // Canto SE
      [0.645, 0.645, 0.975, 0.645],
      [0.645, 0.645, 0.645, 0.975],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
    ],
    doors: {
      d1: { u: 0.645, v: 0.19, orientation: 'vertical' },
    },
    props: [],
  },

  // 5R: rua em T (faixa central + sul); prédio norte largo + cantos SW e SE. Porta d1 (sw↔se) na parede oeste do prédio SE.
  '5R': {
    face: '5R',
    walls: [
      // Prédio norte (row 0 inteiro)
      [0.024, 0.024, 0.975, 0.024],
      [0.024, 0.024, 0.024, 0.355],
      [0.975, 0.024, 0.975, 0.355],
      [0.024, 0.355, 0.975, 0.355],
      // Divisória interna do prédio norte com passagem aberta
      [0.645, 0.024, 0.645, 0.14],
      [0.645, 0.26, 0.645, 0.355],
      // Canto SW
      [0.024, 0.645, 0.355, 0.645],
      [0.024, 0.645, 0.024, 0.975],
      [0.355, 0.645, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      // Canto SE — vão para porta d1 em (0.645, 0.81)
      [0.645, 0.645, 0.975, 0.645],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
      [0.645, 0.645, 0.645, 0.74],
      [0.645, 0.88, 0.645, 0.975],
    ],
    doors: {
      d1: { u: 0.645, v: 0.81, orientation: 'vertical' },
    },
    props: [],
  },

  // 5V: padaria em H; becos de rua no centro-norte e centro-sul. Portas d1 (sw↔se) e d2 (ne↔se) voltadas para os becos.
  '5V': {
    face: '5V',
    walls: [
      // Perímetro externo da padaria em H
      [0.024, 0.024, 0.355, 0.024],
      [0.645, 0.024, 0.975, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.975, 0.024, 0.975, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      [0.645, 0.975, 0.975, 0.975],
      // Beco norte — vão para porta d2 em (0.50, 0.345)
      [0.355, 0.024, 0.355, 0.345],
      [0.645, 0.024, 0.645, 0.345],
      [0.355, 0.345, 0.43, 0.345],
      [0.57, 0.345, 0.645, 0.345],
      // Beco sul — vão para porta d1 em (0.645, 0.81)
      [0.355, 0.655, 0.645, 0.655],
      [0.355, 0.655, 0.355, 0.975],
      [0.645, 0.655, 0.645, 0.74],
      [0.645, 0.88, 0.645, 0.975],
      // Divisórias internas com passagens abertas
      [0.024, 0.345, 0.14, 0.345],
      [0.24, 0.345, 0.355, 0.345],
      [0.024, 0.655, 0.12, 0.655],
      [0.22, 0.655, 0.355, 0.655],
      [0.645, 0.345, 0.76, 0.345],
      [0.88, 0.345, 0.975, 0.345],
      [0.645, 0.655, 0.76, 0.655],
      [0.87, 0.655, 0.975, 0.655],
    ],
    doors: {
      d1: { u: 0.645, v: 0.81, orientation: 'vertical' },
      d2: { u: 0.5, v: 0.345, orientation: 'horizontal' },
    },
    props: [],
  },

  // 6R: praça aberta com um prédio central 1×1. Porta d1 (sw↔se) na parede sul do prédio central.
  '6R': {
    face: '6R',
    walls: [
      [0.335, 0.335, 0.665, 0.335],
      [0.335, 0.335, 0.335, 0.665],
      [0.665, 0.335, 0.665, 0.665],
      // Parede sul com vão para porta d1 em (0.50, 0.665)
      [0.335, 0.665, 0.43, 0.665],
      [0.57, 0.665, 0.665, 0.665],
    ],
    doors: {
      d1: { u: 0.5, v: 0.665, orientation: 'horizontal' },
    },
    props: [],
  },

  // 6V: prédio NE (cols 1-2, row 0) + cripta SW (cols 0-1, row 2). Portas d1 (leste) e d2 (norte) da cripta SW.
  '6V': {
    face: '6V',
    walls: [
      // Prédio NE
      [0.35, 0.024, 0.975, 0.024],
      [0.35, 0.024, 0.35, 0.355],
      [0.975, 0.024, 0.975, 0.355],
      [0.35, 0.355, 0.975, 0.355],
      [0.64, 0.024, 0.64, 0.16],
      // Cripta SW — vão norte para d2 (0.19, 0.645) e vão leste para d1 (0.645, 0.81)
      [0.024, 0.645, 0.12, 0.645],
      [0.26, 0.645, 0.645, 0.645],
      [0.024, 0.645, 0.024, 0.975],
      [0.024, 0.975, 0.645, 0.975],
      [0.645, 0.645, 0.645, 0.74],
      [0.645, 0.88, 0.645, 0.975],
      // Divisória interna da cripta com passagem aberta
      [0.345, 0.645, 0.345, 0.75],
      [0.345, 0.86, 0.345, 0.975],
    ],
    doors: {
      d1: { u: 0.645, v: 0.81, orientation: 'vertical' },
      d2: { u: 0.19, v: 0.645, orientation: 'horizontal' },
    },
    props: [],
  },

  // 7R: forja em L no NW/W + sala de armas NE + sala do poço SE; rua em L entrando pelo leste e saindo pelo sul.
  '7R': {
    face: '7R',
    walls: [
      // Perímetro externo da forja e sala de armas
      [0.024, 0.024, 0.975, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      [0.975, 0.024, 0.975, 0.355],
      // Parede sul da sala de armas NE — vão para porta d1 em (0.81, 0.355)
      [0.645, 0.355, 0.74, 0.355],
      [0.88, 0.355, 0.975, 0.355],
      // Parede diagonal/interna da forja voltada para a rua em L
      [0.355, 0.48, 0.5, 0.355],
      [0.5, 0.355, 0.645, 0.355],
      [0.355, 0.48, 0.355, 0.975],
      // Divisórias internas (passagens abertas)
      [0.645, 0.024, 0.645, 0.12],
      [0.645, 0.22, 0.645, 0.355],
      [0.024, 0.655, 0.12, 0.655],
      [0.24, 0.655, 0.355, 0.655],
      // Sala SE — vão na parede norte para porta d2 em (0.81, 0.645)
      [0.645, 0.645, 0.74, 0.645],
      [0.88, 0.645, 0.975, 0.645],
      [0.645, 0.645, 0.645, 0.975],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
    ],
    doors: {
      d1: { u: 0.81, v: 0.355, orientation: 'horizontal' },
      d2: { u: 0.81, v: 0.645, orientation: 'horizontal' },
    },
    props: [],
  },

  // 7V: encruzilhada central com 4 prédios nos cantos. Porta d1 (nw↔ne) na parede oeste do prédio NE.
  '7V': {
    face: '7V',
    walls: [
      // Canto NW
      [0.024, 0.024, 0.355, 0.024],
      [0.024, 0.024, 0.024, 0.355],
      [0.355, 0.024, 0.355, 0.355],
      [0.024, 0.355, 0.355, 0.355],
      // Canto NE — vão para porta d1 em (0.645, 0.19)
      [0.645, 0.024, 0.975, 0.024],
      [0.975, 0.024, 0.975, 0.355],
      [0.645, 0.355, 0.975, 0.355],
      [0.645, 0.024, 0.645, 0.12],
      [0.645, 0.26, 0.645, 0.355],
      // Canto SW
      [0.024, 0.645, 0.355, 0.645],
      [0.024, 0.645, 0.024, 0.975],
      [0.355, 0.645, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      // Canto SE
      [0.645, 0.645, 0.975, 0.645],
      [0.645, 0.645, 0.645, 0.975],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
    ],
    doors: {
      d1: { u: 0.645, v: 0.19, orientation: 'vertical' },
    },
    props: [],
  },

  // 8R: rua em T (faixa central + sul); prédio norte longo + cantos SW e SE. Porta d1 (ne↔se) na parede norte do prédio SE.
  '8R': {
    face: '8R',
    walls: [
      // Prédio norte
      [0.024, 0.024, 0.975, 0.024],
      [0.024, 0.024, 0.024, 0.355],
      [0.975, 0.024, 0.975, 0.355],
      [0.024, 0.355, 0.975, 0.355],
      [0.54, 0.024, 0.54, 0.13],
      [0.54, 0.24, 0.54, 0.355],
      // Canto SW
      [0.024, 0.645, 0.355, 0.645],
      [0.024, 0.645, 0.024, 0.975],
      [0.355, 0.645, 0.355, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      // Canto SE — vão na parede norte para porta d1 em (0.81, 0.645)
      [0.645, 0.645, 0.74, 0.645],
      [0.88, 0.645, 0.975, 0.645],
      [0.645, 0.645, 0.645, 0.975],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
    ],
    doors: {
      d1: { u: 0.81, v: 0.645, orientation: 'horizontal' },
    },
    props: [],
  },

  // 8V: beco de rua a leste-centro cercado por salas. Porta d1 (sw↔se) na parede sul do beco dando acesso ao quarto SE.
  '8V': {
    face: '8V',
    walls: [
      w430(12, 8, 138, 8),
      w430(141, 14, 141, 119),
      w430(12, 13, 12, 114),
      w430(15, 157, 98, 148),
      w430(161, 9, 257, 9),
      w430(272, 12, 272, 91),
      w430(287, 8, 338, 8),
      w430(289, 150, 420, 150),
      w430(276, 158, 276, 273),
      // Parede sul do beco com vão para porta d1 em (0.81, 0.644)
      [px430(276), px430(277), 0.74, px430(277)],
      [0.88, px430(277), px430(420), px430(277)],
      w430(279, 280, 279, 340),
      w430(131, 300, 148, 411),
      w430(12, 329, 12, 380),
      w430(293, 417, 412, 417),
    ],
    doors: {
      d1: { u: 0.81, v: px430(277), orientation: 'horizontal' },
    },
    props: [['mesa', px430(86), px430(77), 0.59, 90]],
  },

  // 9R: salas ao norte e oeste + pátio da fonte SE; rua em L entrando pelo leste e saindo pelo sul.
  '9R': {
    face: '9R',
    walls: [
      // Perímetro norte e oeste
      [0.024, 0.024, 0.975, 0.024],
      [0.024, 0.024, 0.024, 0.975],
      [0.024, 0.975, 0.355, 0.975],
      [0.975, 0.024, 0.975, 0.355],
      // Parede sul da ala norte — vão para porta d1 em (0.50, 0.355)
      [0.19, 0.355, 0.43, 0.355],
      [0.57, 0.355, 0.975, 0.355],
      // Parede leste da ala oeste — vão para porta d2 em (0.355, 0.50)
      [0.355, 0.355, 0.355, 0.43],
      [0.355, 0.57, 0.355, 0.975],
      // Divisória interna da ala norte com passagem aberta
      [0.645, 0.024, 0.645, 0.13],
      [0.645, 0.25, 0.645, 0.355],
      // Sala da fonte SE
      [0.645, 0.645, 0.975, 0.645],
      [0.645, 0.645, 0.645, 0.975],
      [0.975, 0.645, 0.975, 0.975],
      [0.645, 0.975, 0.975, 0.975],
    ],
    doors: {
      d1: { u: 0.5, v: 0.355, orientation: 'horizontal' },
      d2: { u: 0.355, v: 0.5, orientation: 'vertical' },
    },
    props: [],
  },

  // 9V: rua na coluna oeste e faixa central; prédio NE (cols 1-2, row 0) + prédio SE (cols 1-2, row 2).
  '9V': {
    face: '9V',
    walls: [
      w430(159, 9, 321, 9),
      w430(321, 9, 419, 9),
      w430(157, 13, 147, 130),
      w430(420, 14, 420, 147),
      w430(199, 151, 365, 157),
      // Parede norte do prédio SE — vão existente para porta d2 em (0.616, 0.642)
      w430(164, 276, 211, 276),
      w430(319, 276, 417, 276),
      // Parede oeste do prédio SE — vão para porta d1 em (0.367, 0.80)
      [px430(158), px430(287), px430(158), 0.73],
      [px430(158), 0.87, px430(158), px430(414)],
      w430(159, 418, 287, 418),
      w430(287, 418, 398, 418),
      w430(420, 279, 420, 378),
    ],
    doors: {
      d1: { u: px430(158), v: 0.8, orientation: 'vertical' },
      d2: { u: r4((211 + 319) / 2 / 430), v: px430(276), orientation: 'horizontal' },
    },
    props: [
      ['escombros', px430(253), px430(111), 0.83, 34],
      ['escombros', px430(304), px430(104), 0.62, -12],
    ],
  },
}

/**
 * Extrai `{ tileInstanceId, doorLocalId }` de um `DoorId` no padrão da engine (`<tileId>:door:<localId>`).
 */
export function parseTileDoorId(
  doorId: string,
): { readonly tileInstanceId: string; readonly doorLocalId: string } | null {
  const marker = ':door:'
  const idx = doorId.indexOf(marker)
  if (idx <= 0 || idx + marker.length >= doorId.length) {
    return null
  }
  return {
    tileInstanceId: doorId.slice(0, idx),
    doorLocalId: doorId.slice(idx + marker.length),
  }
}

/**
 * Converte um segmento de parede normalizado [0..1] para transformações locais dentro do grupo da peça.
 * Escala automaticamente comprimento, altura e espessura proporcionalmente a `tileSize / DEFAULT_TILE_SIZE`.
 */
export function resolveWallSegmentLocal(
  wall: WallSegmentUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedWallWorld {
  const [u1, v1, u2, v2] = wall
  const scaleFactor = tileSize / DEFAULT_TILE_SIZE
  const dx = (u2 - u1) * tileSize
  const dz = (v2 - v1) * tileSize
  const length = Math.hypot(dx, dz)
  const localX = ((u1 + u2) / 2 - 0.5) * tileSize
  const localZ = ((v1 + v2) / 2 - 0.5) * tileSize

  return {
    localPosition: [cleanZero(localX), 0, cleanZero(localZ)],
    localRotationY: cleanZero(-Math.atan2(dz, dx)),
    length,
    scale: [
      length / WALL_MODEL_NATIVE_LENGTH,
      WALL_BASE_HEIGHT_SCALE * scaleFactor,
      WALL_BASE_THICKNESS_SCALE * scaleFactor,
    ],
  }
}

/**
 * Converte um prop normalizado [0..1] para posição e escala locais dentro do grupo da peça.
 */
export function resolvePropPlacementLocal(
  prop: PropPlacementUV,
  tileSize: number = DEFAULT_TILE_SIZE,
): ResolvedPropWorld {
  const [asset, u, v, baseScale, yawDeg = 0] = prop
  const scaleFactor = tileSize / DEFAULT_TILE_SIZE
  return {
    asset,
    localPosition: [cleanZero((u - 0.5) * tileSize), 0, cleanZero((v - 0.5) * tileSize)],
    rotationY: cleanZero((yawDeg * Math.PI) / 180),
    scale: baseScale * scaleFactor,
  }
}

/**
 * Converte uma âncora de porta normalizada [0..1] em coordenadas mundiais 3D,
 * aplicando rotação da peça (`0 | 90 | 180 | 270`) e redimensionamento (`tileSize`).
 */
export function resolveDoorAnchorWorld(
  anchor: DoorAnchorUV,
  tileInstanceId: string,
  face: string,
  doorLocalId: string,
  tileCenter: WorldVec3,
  tileSize: number = DEFAULT_TILE_SIZE,
  rotation: QuarterTurn = 0,
  elevationY = 0,
): ResolvedDoorWorld {
  const scaleFactor = tileSize / DEFAULT_TILE_SIZE
  const localOffsetX = (anchor.u - 0.5) * tileSize
  const localOffsetZ = (anchor.v - 0.5) * tileSize
  const [rotX, rotZ] = rotateLocalOffsetXZ(localOffsetX, localOffsetZ, rotation)

  const baseRotationY = anchor.orientation === 'vertical' ? Math.PI / 2 : 0
  const rotationY = cleanZero(baseRotationY + quarterTurnToRadians(rotation))

  // A normal aponta perpendicularmente à parede após a rotação da peça
  const baseNormalX = anchor.orientation === 'vertical' ? 1 : 0
  const baseNormalZ = anchor.orientation === 'vertical' ? 0 : 1
  const [normX, normZ] = rotateLocalOffsetXZ(baseNormalX, baseNormalZ, rotation)
  const axis: EdgeAxis = Math.abs(normX) > Math.abs(normZ) ? 'horizontal' : 'vertical'

  return {
    position: [
      cleanZero(tileCenter[0] + rotX),
      cleanZero(elevationY),
      cleanZero(tileCenter[2] + rotZ),
    ],
    rotationY,
    axis,
    normal: [cleanZero(normX), 0, cleanZero(normZ)],
    span: DOOR_OPENING_HALF_UV * 2 * tileSize,
    scaleFactor,
    tileInstanceId,
    face,
    doorLocalId,
  }
}

/**
 * Resolve a posição mundial exata de uma porta lógica (`t0:door:d1`) a partir da lista
 * de peças do tabuleiro, retornando `null` se a peça/porta não estiver cadastrada.
 */
export function resolveBoardDoorPlacement(
  doorId: string,
  tiles: readonly BoardTileData[],
  tileSize: number = DEFAULT_TILE_SIZE,
  elevationY = 0,
): ResolvedDoorWorld | null {
  const parsed = parseTileDoorId(doorId)
  if (!parsed) return null

  const tile = tiles.find(t => t.id === parsed.tileInstanceId)
  if (!tile) return null

  const arch = TILE_ARCHITECTURE[tile.face]
  if (!arch) return null

  const anchor = arch.doors[parsed.doorLocalId]
  if (!anchor) return null

  const metrics = computeBoardGridMetrics(tiles, tileSize)
  const tileCenter = tileCoordToWorldCenter(tile.coord, metrics)

  return resolveDoorAnchorWorld(
    anchor,
    parsed.tileInstanceId,
    tile.face,
    parsed.doorLocalId,
    tileCenter,
    tileSize,
    tile.orientation,
    elevationY,
  )
}

function cleanZero(value: number): number {
  return Object.is(value, -0) || Math.abs(value) < 1e-12 ? 0 : value
}
