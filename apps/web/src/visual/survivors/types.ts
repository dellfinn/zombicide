/**
 * Contratos públicos e compartilhados 3D do módulo de miniaturas de sobreviventes.
 *
 * Sistema de coordenadas (Contrato Compartilhado 3D):
 * - Plano horizontal XZ, altura em +Y.
 * - Topo das peças do tabuleiro em Y = 0; base das miniaturas apoiada em Y = 0.
 * - Escala padrão: DEFAULT_TILE_SIZE = 5 unidades Three.js por peça quadrada.
 * - Rotação: QuarterTurn = 0 | 90 | 180 | 270 graus horários olhando de +Y para baixo.
 */

export type WorldVec3 = readonly [number, number, number];

export type QuarterTurn = 0 | 90 | 180 | 270;

export type SurvivorDangerLevel = "blue" | "yellow" | "orange" | "red";

export interface ZoneWorldBounds {
  readonly zoneId: string;
  readonly tileId: string;
  readonly center: WorldVec3;
  readonly width: number;
  readonly depth: number;
  readonly polygon?: readonly WorldVec3[];
}

export type SurvivorArchetype = "warrior" | "cleric" | "duelist" | "mage" | "smith" | "ranger";

export type SurvivorWeaponVisual =
  | "sword"
  | "shield_sword"
  | "dagger"
  | "staff"
  | "hammer"
  | "bow"
  | "none";

export interface SurvivorPalette {
  /** Cor primária de armadura / túnica. */
  readonly primary: string;
  /** Cor secundária de couro / calças / forro. */
  readonly secondary: string;
  /** Cor de destaque (capa, faixa, brasão ou cristal). */
  readonly accent: string;
  /** Metal escurecido ou aço envelhecido. */
  readonly metal: string;
  /** Tom de pele do personagem. */
  readonly skin: string;
  /** Cor de capa ou capuz (opcional). */
  readonly cloak?: string;
}

/**
 * Definição puramente visual do modelo 3D de um sobrevivente.
 * Mantida estritamente separada do estado de domínio (SurvivorVisualState).
 */
export interface SurvivorModelSpec {
  readonly modelId: string;
  readonly archetype: SurvivorArchetype;
  readonly weapon: SurvivorWeaponVisual;
  readonly palette: SurvivorPalette;
  /** Identificador lógico do herói no manifesto 3D (ex.: 'baldric', 'silas'). */
  readonly heroId?: string;
  /** URL opcional de um asset GLB/GLTF. Quando ausente ou inválido, usa fallback procedural. */
  readonly modelUrl?: string | null;
  /** URL opcional do arquivo GLB separado de animações esqueléticas. */
  readonly animationUrl?: string | null;
  /** Nós de apresentação soltos no GLB a ocultar antes de medir/equipar. */
  readonly presentationNodes?: readonly string[];
  /** Nome do nó da base embutida no GLB (ocultado para não duplicar a base da mesa). */
  readonly baseNodeName?: string;
  /** Multiplicador de escala do modelo (padrão 1). */
  readonly modelScale?: number;
  /** Deslocamento vertical adicional para compensar pivôs de GLB/GLTF (padrão 0). */
  readonly modelYOffset?: number;
  /** Raio da base circular da miniatura em unidades de mundo (padrão 0.42). */
  readonly baseRadius?: number;
  /** Ajuste angular em radianos aplicado à frente do modelo GLB/GLTF. */
  readonly facingOffsetRad?: number;
}

export type SurvivorAnimationKind = "idle" | "move" | "attack" | "interact" | "damage" | "defeated";

/**
 * Evento puramente visual disparado a partir de ações já confirmadas pelo domínio/servidor.
 */
export interface SurvivorAnimationEvent {
  /** Identificador único/monotônico para disparar novas reproduções do mesmo tipo. */
  readonly id: string;
  readonly kind: Exclude<SurvivorAnimationKind, "idle">;
  /** Alvo opcional no espaço do mundo para orientar ataque ou interação. */
  readonly targetPosition?: WorldVec3;
  /** Duração opcional em milissegundos. */
  readonly durationMs?: number;
}

/**
 * Estado visual do personagem derivado do domínio (CharacterSheetViewModel / estado da sala).
 * Não contém regras de jogo, habilidades ou lógica de combate.
 */
export interface SurvivorVisualState {
  readonly entityId: string;
  readonly name: string;
  readonly shortTag?: string;
  readonly controllerId: string;
  readonly zoneId: string;
  /** Cor configurável por jogador para o anel da base circular. */
  readonly playerColor: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly actionsRemaining: number;
  readonly maxActions?: number;
  readonly dangerLevel?: SurvivorDangerLevel;
  readonly isActiveTurn: boolean;
  readonly isSelected: boolean;
  readonly isHovered?: boolean;
  readonly isDefeated?: boolean;
  readonly facing?: QuarterTurn;
  readonly facingRad?: number;
  readonly activeAnimation?: SurvivorAnimationEvent | null;
  /** IDs dos itens equipados nas mãos para encaixe 3D em RightHand / LeftHand. */
  readonly equippedHandItemIds?: readonly string[];
  /** Pontos de caminho confirmado pelo motor para deslocamento sem atravessar paredes. */
  readonly pathWaypoints?: readonly WorldVec3[];
}

/**
 * Combinação de estado de domínio + especificação visual do modelo.
 */
export interface SurvivorVisualEntry {
  readonly state: SurvivorVisualState;
  readonly model: SurvivorModelSpec;
}

/**
 * Subconjunto estrutural compatível com CharacterSheetViewModel de packages/engine/view/types.ts.
 */
export interface CharacterSheetViewCompatible {
  readonly characterId: string;
  readonly name: string;
  readonly controllerId: string;
  readonly zoneId: string;
  readonly health: number;
  readonly maxHealth: number;
  readonly actionsRemaining: number;
  readonly dangerLevel: SurvivorDangerLevel;
  readonly isActiveTurn: boolean;
}

export type ModelLoadStatus = "procedural" | "loading" | "loaded" | "fallback";

export type SurvivorLabelMode = "always" | "selected-or-active" | "hover" | "none";

export interface ResolvedSurvivorVisualFlags {
  readonly isDefeated: boolean;
  readonly isWounded: boolean;
  readonly isCritical: boolean;
  readonly isExhausted: boolean;
  readonly healthRatio: number;
  readonly clampedHealth: number;
  readonly safeMaxHealth: number;
  readonly clampedActions: number;
  readonly safeMaxActions: number;
  readonly shortTag: string;
  readonly baseRingColor: string;
  readonly statusHaloColor: string | null;
  readonly accentEmissiveIntensity: number;
  readonly animationKind: SurvivorAnimationKind;
  readonly facingRad: number;
  readonly modelSource: "gltf" | "procedural";
}

export interface AnimationTransformSample {
  readonly yOffset: number;
  readonly forwardOffset: number;
  readonly pitchRad: number;
  readonly rollRad: number;
  readonly yawOffsetRad: number;
  readonly scaleY: number;
  readonly damageFlash: number;
  readonly active: boolean;
}

export interface ZoneSlotLayoutOptions {
  /** Margem interna mínima em relação às bordas da zona (padrão 0.08). */
  readonly edgeMargin?: number;
  /** Espaço mínimo extra entre duas bases circulares (padrão 0.06). */
  readonly minGap?: number;
  /** Escala mínima permitida para acomodar aglomerações (padrão 0.68). */
  readonly minScaleFactor?: number;
  /** Quantidade máxima de miniaturas renderizadas simultaneamente na zona (padrão 8). */
  readonly maxVisibleSlots?: number;
  /** Limiar a partir do qual a zona é considerada aglomerada (padrão 5). */
  readonly crowdThreshold?: number;
  /** Quando true, desloca um sobrevivente solitário do centro para deixar espaço livre para inimigos na mesma zona. */
  readonly leaveRoomForEnemies?: boolean;
}

export interface ZoneSlotOffset {
  readonly slotIndex: number;
  /** Deslocamento local relativo ao centro da zona [dx, 0, dz]. */
  readonly offset: WorldVec3;
  /** Posição absoluta no mundo [x, 0, z], com Y = 0. */
  readonly worldPosition: WorldVec3;
  /** Fator de escala aplicado à miniatura para evitar sobreposição. */
  readonly scaleFactor: number;
  /** Indica se a miniatura é exibida individualmente ou resumida no contador de aglomeração. */
  readonly visible: boolean;
}

export interface ZoneCrowdSummary {
  readonly zoneId: string;
  readonly totalCount: number;
  readonly visibleCount: number;
  readonly overflowCount: number;
  readonly isCrowded: boolean;
  /** Texto resumido para badge visual de aglomeração (ex.: "10" ou "6"). */
  readonly badgeText: string | null;
  readonly effectiveBaseRadius: number;
  readonly minCenterDistance: number;
}

export interface ZoneSlotLayoutResult {
  readonly slots: readonly ZoneSlotOffset[];
  readonly summary: ZoneCrowdSummary;
}

export interface AssignedZoneSlot extends ZoneSlotOffset {
  readonly entityId: string;
}

export interface AssignedZoneLayoutResult {
  readonly assignments: readonly AssignedZoneSlot[];
  readonly byEntityId: Readonly<Record<string, AssignedZoneSlot>>;
  readonly summary: ZoneCrowdSummary;
}

export interface SurvivorInteractionHandlers {
  readonly onSelect?: (entityId: string, zoneId: string) => void;
  readonly onHoverChange?: (entityId: string | null, zoneId: string | null) => void;
  readonly onInspectZoneCrowd?: (zoneId: string, summary: ZoneCrowdSummary) => void;
  readonly onModelStatusChange?: (entityId: string, status: ModelLoadStatus) => void;
}

export interface SurvivorMiniatureProps {
  readonly state: SurvivorVisualState;
  readonly model: SurvivorModelSpec;
  /** Posição alvo no mundo [x, y, z]; a base apoia em y (normalmente 0). */
  readonly position: WorldVec3;
  /** Escala adicional aplicada pelo layout de zona (padrão 1). */
  readonly scale?: number;
  /** Controla exibição do rótulo HTML compacto (nome/sigla, vida, ações). */
  readonly labelMode?: SurvivorLabelMode;
  /** Reduz animações contínuas (ex.: pulso de turno ativo). */
  readonly reducedMotion?: boolean;
  /** Adia o download de animações e armas secundárias até a cena inicial ficar pronta. */
  readonly deferSecondaryAssets?: boolean;
  /** Adia o download do GLB corporal de heróis não-ativos até a cena inicial ficar pronta. */
  readonly deferModelLoad?: boolean;
  /** Velocidade de interpolação de deslocamento entre zonas (padrão 10). */
  readonly moveLerpSpeed?: number;
  readonly onSelect?: (entityId: string, zoneId: string) => void;
  readonly onHoverChange?: (entityId: string | null, zoneId: string | null) => void;
  readonly onModelStatusChange?: (entityId: string, status: ModelLoadStatus) => void;
}

export interface SurvivorGroupProps extends SurvivorInteractionHandlers {
  readonly zoneBounds: ZoneWorldBounds;
  readonly survivors: readonly SurvivorVisualEntry[];
  readonly baseRadius?: number;
  readonly layoutOptions?: ZoneSlotLayoutOptions;
  readonly labelMode?: SurvivorLabelMode;
  readonly reducedMotion?: boolean;
  readonly moveLerpSpeed?: number;
  readonly showCrowdBadge?: boolean;
}

export interface SurvivorsLayerProps extends SurvivorInteractionHandlers {
  readonly survivors: readonly SurvivorVisualEntry[];
  readonly zoneBoundsById: Readonly<Record<string, ZoneWorldBounds>>;
  readonly contestedZoneIds?: ReadonlySet<string>;
  readonly baseRadius?: number;
  readonly layoutOptions?: ZoneSlotLayoutOptions;
  readonly labelMode?: SurvivorLabelMode;
  readonly reducedMotion?: boolean;
  readonly deferSecondaryAssets?: boolean;
  readonly moveLerpSpeed?: number;
  readonly showCrowdBadge?: boolean;
}
