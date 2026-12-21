export type GameCursorKind = "default" | "pointer" | "grab" | "attack" | "disabled";

export interface GameCursorSpec {
  readonly kind: GameCursorKind;
  readonly filename: string;
  readonly publicPath: string;
  readonly hotspotX: number;
  readonly hotspotY: number;
  readonly fallback: "auto" | "pointer" | "grab" | "crosshair" | "not-allowed";
  readonly cssVar: `--game-cursor-${GameCursorKind}`;
  readonly label: string;
}

export const GAME_CURSORS: Readonly<Record<GameCursorKind, GameCursorSpec>> = {
  default: {
    kind: "default",
    filename: "cursor-default.svg",
    publicPath: "/cursors/cursor-default.svg",
    hotspotX: 3,
    hotspotY: 2,
    fallback: "auto",
    cssVar: "--game-cursor-default",
    label: "Padrão (navegação e HUD)",
  },
  pointer: {
    kind: "pointer",
    filename: "cursor-pointer.svg",
    publicPath: "/cursors/cursor-pointer.svg",
    hotspotX: 3,
    hotspotY: 3,
    fallback: "pointer",
    cssVar: "--game-cursor-pointer",
    label: "Interativo (botões, cartas e fichas)",
  },
  grab: {
    kind: "grab",
    filename: "cursor-grab.svg",
    publicPath: "/cursors/cursor-grab.svg",
    hotspotX: 16,
    hotspotY: 16,
    fallback: "grab",
    cssVar: "--game-cursor-grab",
    label: "Arrastar câmera / tabuleiro",
  },
  attack: {
    kind: "attack",
    filename: "cursor-attack.svg",
    publicPath: "/cursors/cursor-attack.svg",
    hotspotX: 3,
    hotspotY: 2,
    fallback: "crosshair",
    cssVar: "--game-cursor-attack",
    label: "Combate / alvo inimigo",
  },
  disabled: {
    kind: "disabled",
    filename: "cursor-disabled.svg",
    publicPath: "/cursors/cursor-disabled.svg",
    hotspotX: 16,
    hotspotY: 16,
    fallback: "not-allowed",
    cssVar: "--game-cursor-disabled",
    label: "Ação indisponível / bloqueada",
  },
};

export const GAME_CURSOR_LIST: readonly GameCursorSpec[] = [
  GAME_CURSORS.default,
  GAME_CURSORS.pointer,
  GAME_CURSORS.grab,
  GAME_CURSORS.attack,
  GAME_CURSORS.disabled,
];

export function buildCursorCssValue(kind: GameCursorKind, baseUrl = "/"): string {
  const spec = GAME_CURSORS[kind];
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const relativePath = spec.publicPath.replace(/^\/+/, "");
  return `url("${normalizedBase}${relativePath}") ${spec.hotspotX} ${spec.hotspotY}, ${spec.fallback}`;
}

export interface GameCursorContext {
  readonly isDisabled?: boolean;
  readonly isDraggingBoard?: boolean;
  readonly hasTargetedEnemy?: boolean;
  readonly isInteractive?: boolean;
}

export function resolveGameCursor(ctx: GameCursorContext): GameCursorKind {
  if (ctx.isDisabled === true) return "disabled";
  if (ctx.isDraggingBoard === true) return "grab";
  if (ctx.hasTargetedEnemy === true) return "attack";
  if (ctx.isInteractive === true) return "pointer";
  return "default";
}
