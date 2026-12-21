import type {
  AnimationTransformSample,
  CharacterSheetViewCompatible,
  QuarterTurn,
  ResolvedSurvivorVisualFlags,
  SurvivorAnimationEvent,
  SurvivorAnimationKind,
  SurvivorModelSpec,
  SurvivorVisualState,
} from "./types";

const DEFEATED_RING_COLOR = "#4a4745";
const ACTIVE_HALO_COLOR = "#f2c15a";
const SELECTED_HALO_COLOR = "#7de0d0";
const DAMAGE_HALO_COLOR = "#d9483b";

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function deriveShortTag(name: string, explicitShortTag?: string): string {
  const explicit = explicitShortTag?.trim() ?? "";
  const fallback = name.trim();
  const chosen = explicit.length > 0 ? explicit : fallback.length > 0 ? fallback : "Sobrevivente";
  return chosen.toUpperCase();
}

export function isValidModelUrl(url: string | null | undefined): boolean {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (trimmed.length === 0) return false;
  if (/^(javascript|vbscript):/i.test(trimmed)) return false;
  if (/^blob:/i.test(trimmed)) return true;
  if (/^data:model\/gltf(-binary|\+json)/i.test(trimmed)) return true;

  const withoutQuery = trimmed.split(/[?#]/)[0];
  return /\.(glb|gltf)$/i.test(withoutQuery);
}

export function resolveFacingRadians(
  facingRad: number | undefined,
  facing: QuarterTurn | undefined,
): number {
  if (typeof facingRad === "number" && Number.isFinite(facingRad)) {
    return facingRad === 0 ? 0 : facingRad;
  }
  if (facing === 0) return 0;
  if (facing === 90 || facing === 180 || facing === 270) {
    return -(facing * Math.PI) / 180;
  }
  return 0;
}

function resolveStatusHaloColor(
  state: SurvivorVisualState,
  animationKind: SurvivorAnimationKind,
  isDefeated: boolean,
): string | null {
  if (animationKind === "damage") return DAMAGE_HALO_COLOR;
  if (state.isActiveTurn && !isDefeated) return ACTIVE_HALO_COLOR;
  if (state.isSelected) return SELECTED_HALO_COLOR;
  return null;
}

function resolveAccentEmissiveIntensity(
  state: SurvivorVisualState,
  animationKind: SurvivorAnimationKind,
  isDefeated: boolean,
  isExhausted: boolean,
): number {
  if (isDefeated) return 0;
  if (animationKind === "damage") return 0.7;
  if (state.isActiveTurn) return 0.45;
  if (state.isSelected) return 0.32;
  if (state.isHovered === true) return 0.22;
  if (isExhausted) return 0.02;
  return 0.08;
}

export function resolveSurvivorVisualFlags(
  state: SurvivorVisualState,
  model?: Pick<SurvivorModelSpec, "modelUrl">,
): ResolvedSurvivorVisualFlags {
  const safeMaxHealth = Math.max(1, Math.floor(state.maxHealth));
  const clampedHealth = clamp(Math.floor(state.health), 0, safeMaxHealth);
  const isDefeated = Boolean(state.isDefeated) || clampedHealth <= 0;
  const safeMaxActions = Math.max(
    1,
    Math.floor(state.maxActions ?? Math.max(3, state.actionsRemaining)),
  );
  const clampedActions = isDefeated
    ? 0
    : clamp(Math.floor(state.actionsRemaining), 0, safeMaxActions);
  const isExhausted = !isDefeated && clampedActions <= 0;
  const animationKind: SurvivorAnimationKind = isDefeated
    ? "defeated"
    : (state.activeAnimation?.kind ?? "idle");

  return {
    isDefeated,
    isWounded: !isDefeated && clampedHealth < safeMaxHealth,
    isCritical: !isDefeated && clampedHealth <= 1 && safeMaxHealth > 1,
    isExhausted,
    healthRatio: clampedHealth / safeMaxHealth,
    clampedHealth,
    safeMaxHealth,
    clampedActions,
    safeMaxActions,
    shortTag: deriveShortTag(state.name, state.shortTag),
    baseRingColor: isDefeated ? DEFEATED_RING_COLOR : state.playerColor,
    statusHaloColor: resolveStatusHaloColor(state, animationKind, isDefeated),
    accentEmissiveIntensity: resolveAccentEmissiveIntensity(
      state,
      animationKind,
      isDefeated,
      isExhausted,
    ),
    animationKind,
    facingRad: resolveFacingRadians(state.facingRad, state.facing),
    modelSource: isValidModelUrl(model?.modelUrl) ? "gltf" : "procedural",
  };
}

const IDLE_SAMPLE: AnimationTransformSample = {
  yOffset: 0,
  forwardOffset: 0,
  pitchRad: 0,
  rollRad: 0,
  yawOffsetRad: 0,
  scaleY: 1,
  damageFlash: 0,
  active: false,
};

function sampleMoveAnimation(t: number): AnimationTransformSample {
  const arc = Math.sin(t * Math.PI);
  return {
    yOffset: arc * 0.16,
    forwardOffset: 0,
    pitchRad: arc * 0.1,
    rollRad: Math.sin(t * Math.PI * 2) * 0.06,
    yawOffsetRad: 0,
    scaleY: 1 + arc * 0.04,
    damageFlash: 0,
    active: t < 1,
  };
}

function sampleAttackAnimation(t: number): AnimationTransformSample {
  const lunge =
    t < 0.4 ? Math.sin((t / 0.4) * Math.PI * 0.5) : Math.cos(((t - 0.4) / 0.6) * Math.PI * 0.5);
  return {
    yOffset: lunge * 0.08,
    forwardOffset: lunge * 0.34,
    pitchRad: lunge * 0.24,
    rollRad: 0,
    yawOffsetRad: Math.sin(t * Math.PI) * 0.28,
    scaleY: 1,
    damageFlash: 0,
    active: t < 1,
  };
}

function sampleDamageAnimation(t: number): AnimationTransformSample {
  const decay = 1 - t;
  const shake = Math.sin(t * Math.PI * 5) * decay;
  return {
    yOffset: Math.sin(t * Math.PI) * 0.09,
    forwardOffset: -decay * 0.14,
    pitchRad: -decay * 0.22,
    rollRad: shake * 0.18,
    yawOffsetRad: 0,
    scaleY: 1 - decay * 0.08,
    damageFlash: decay,
    active: t < 1,
  };
}

export function computeAnimationSample(
  kind: SurvivorAnimationKind,
  progress: number,
): AnimationTransformSample {
  const t = clamp(progress, 0, 1);
  if (kind === "idle") return IDLE_SAMPLE;
  if (kind === "move") return sampleMoveAnimation(t);
  if (kind === "attack") return sampleAttackAnimation(t);
  if (kind === "damage") return sampleDamageAnimation(t);
  if (kind === "interact") {
    const pulse = Math.sin(t * Math.PI);
    return {
      yOffset: pulse * 0.05,
      forwardOffset: pulse * 0.12,
      pitchRad: pulse * 0.22,
      rollRad: 0,
      yawOffsetRad: 0,
      scaleY: 1 - pulse * 0.06,
      damageFlash: 0,
      active: t < 1,
    };
  }
  const easeOut = 1 - Math.pow(1 - t, 3);
  return {
    yOffset: 0,
    forwardOffset: 0,
    pitchRad: easeOut * (Math.PI * 0.44),
    rollRad: easeOut * 0.16,
    yawOffsetRad: 0,
    scaleY: 1,
    damageFlash: 0,
    active: t < 1,
  };
}

export interface AdaptCharacterSheetOptions {
  readonly playerColor: string;
  readonly isSelected?: boolean;
  readonly isHovered?: boolean;
  readonly shortTag?: string;
  readonly maxActions?: number;
  readonly facing?: QuarterTurn;
  readonly facingRad?: number;
  readonly activeAnimation?: SurvivorAnimationEvent | null;
}

export function adaptCharacterSheetToVisualState(
  sheet: CharacterSheetViewCompatible,
  options: AdaptCharacterSheetOptions,
): SurvivorVisualState {
  return {
    entityId: sheet.characterId,
    name: sheet.name,
    shortTag: options.shortTag,
    controllerId: sheet.controllerId,
    zoneId: sheet.zoneId,
    playerColor: options.playerColor,
    health: sheet.health,
    maxHealth: sheet.maxHealth,
    actionsRemaining: sheet.actionsRemaining,
    maxActions: options.maxActions,
    dangerLevel: sheet.dangerLevel,
    isActiveTurn: sheet.isActiveTurn,
    isSelected: Boolean(options.isSelected),
    isHovered: Boolean(options.isHovered),
    isDefeated: sheet.health <= 0,
    facing: options.facing,
    facingRad: options.facingRad,
    activeAnimation: options.activeAnimation ?? null,
  };
}
