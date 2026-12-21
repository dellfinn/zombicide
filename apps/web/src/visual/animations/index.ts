export {
  CharacterAnimationController,
  type AnimationControllerOptions,
} from "./AnimationController.ts";

export {
  EQUIPMENT_STANCES,
  resolveEquipmentStance,
  resolveClipNameForStance,
  resolveWeaponClipName,
} from "./stanceResolver.ts";

export {
  LOOPING_CLIP_NAMES,
  LOOPING_CLIP_PREFIXES,
  VISUAL_STATE_TO_CLIP,
  type EquipmentStance,
  type CharacterClipName,
  type ObjectClipName,
  type PlayAnimationOptions,
  type VisualAnimationState,
} from "./types.ts";
