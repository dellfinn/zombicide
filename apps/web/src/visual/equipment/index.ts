export {
  CHARACTER_EQUIPMENT_OVERRIDES,
  CHARACTER_SCALE_OVERRIDES,
  DEFAULT_EQUIPMENT_ATTACHMENTS,
  DEFAULT_PRESENTATION_NODES,
  LEFT_HAND_MIRROR,
  STANCE_ATTACHMENT_OVERRIDES,
  resolveEquipmentAttachment,
  resolveEquipmentLoadout,
  type EquipmentAttachmentConfig,
  type EquipmentAttachmentStance,
  type EquipmentHandedness,
  type ResolvedEquippedSlot,
  type SkeletonBoneName,
} from "./attachmentConfig";

export {
  attachEquipmentToSkeleton,
  attachNecromancerSignatureProps,
  clearAttachedEquipment,
  findSkeletonBone,
  prepareCharacterGltfHierarchy,
} from "./attachEquipment";
