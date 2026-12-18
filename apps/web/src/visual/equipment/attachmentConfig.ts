import type { EquipmentAssetId } from '../assets/assetManifest.ts'

export type SkeletonBoneName =
  | 'RightHand'
  | 'LeftHand'
  | 'Chest'
  | 'Spine'
  | 'Hips'
  | 'Head'

export type EquipmentHandedness = 'right' | 'left' | 'either' | 'body' | 'back'

export interface EquipmentAttachmentConfig {
  readonly boneName: SkeletonBoneName
  readonly positionOffset: readonly [number, number, number]
  readonly rotationOffset: readonly [number, number, number]
  readonly scale: number
  readonly handedness: EquipmentHandedness
  /**
   * Armaduras rígidas (couro, placas, cota de malha) ficam como `false` no corpo
   * para evitar clipping na malha do personagem e aparecem na ficha/inventário 3D.
   */
  readonly visibleWhenEquipped: boolean
}

/**
 * Nós de apresentação soltos nos GLBs originais que devem ser ocultados
 * antes do cálculo de bounds e da montagem de equipamentos reais.
 */
export const DEFAULT_PRESENTATION_NODES: Readonly<Record<string, readonly string[]>> = {
  baldric: ['Espada', 'Cajado'],
  ann: ['Espada', 'Espada_2'],
  silas: ['Espada', 'Arco', 'Aljava'],
  nelly: ['Espada'],
  samson: ['Martelo'],
  clovis: ['Espada', 'Espada_2'],
  necromante: ['Cajado', 'Caveira'],
}

/**
 * Encaixes padrão em ossos do esqueleto (GLBs têm origem na empunhadura e eixo longo em +Y;
 * escudo tem frente em +Z).
 */
export const DEFAULT_EQUIPMENT_ATTACHMENTS: Readonly<
  Record<EquipmentAssetId, EquipmentAttachmentConfig>
> = {
  espada: {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  'espada-curta': {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  adaga: {
    boneName: 'RightHand',
    positionOffset: [0, 0.01, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  machado: {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  'machado-duplo': {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1.05,
    handedness: 'right',
    visibleWhenEquipped: true,
  },
  martelo: {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.02],
    rotationOffset: [Math.PI * 0.45, 0, 0],
    scale: 1,
    handedness: 'right',
    visibleWhenEquipped: true,
  },
  'arco-curto': {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.03],
    rotationOffset: [0, Math.PI * 0.5, 0],
    scale: 1,
    handedness: 'left',
    visibleWhenEquipped: true,
  },
  'arco-longo': {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.03],
    rotationOffset: [0, Math.PI * 0.5, 0],
    scale: 1,
    handedness: 'left',
    visibleWhenEquipped: true,
  },
  besta: {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.04],
    rotationOffset: [Math.PI * 0.5, 0, 0],
    scale: 1,
    handedness: 'right',
    visibleWhenEquipped: true,
  },
  'besta-de-mao': {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.03],
    rotationOffset: [Math.PI * 0.5, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  'besta-de-repeticao': {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.04],
    rotationOffset: [Math.PI * 0.5, 0, 0],
    scale: 1,
    handedness: 'right',
    visibleWhenEquipped: true,
  },
  'besta-orc': {
    boneName: 'RightHand',
    positionOffset: [0, 0.02, 0.04],
    rotationOffset: [Math.PI * 0.5, 0, 0],
    scale: 1,
    handedness: 'right',
    visibleWhenEquipped: true,
  },
  flecha: {
    boneName: 'Spine',
    positionOffset: [0.06, 0.12, -0.14],
    rotationOffset: [0.15, 0, -0.25],
    scale: 0.9,
    handedness: 'back',
    visibleWhenEquipped: false,
  },
  virote: {
    boneName: 'Hips',
    positionOffset: [0.1, 0, -0.05],
    rotationOffset: [0, 0, 0],
    scale: 0.9,
    handedness: 'back',
    visibleWhenEquipped: false,
  },
  escudo: {
    boneName: 'LeftHand',
    positionOffset: [-0.04, 0.02, 0.06],
    rotationOffset: [0, -Math.PI * 0.35, 0],
    scale: 1,
    handedness: 'left',
    visibleWhenEquipped: true,
  },
  'armadura-de-couro': {
    boneName: 'Chest',
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  'armadura-de-placas': {
    boneName: 'Chest',
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  'cota-de-malha': {
    boneName: 'Chest',
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  grimorio: {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.05],
    rotationOffset: [0.25, 0, 0],
    scale: 0.92,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  'grimorio-azul': {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.05],
    rotationOffset: [0.25, 0, 0],
    scale: 0.92,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  pergaminho: {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.04],
    rotationOffset: [0.2, 0, 0],
    scale: 0.9,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  tocha: {
    boneName: 'LeftHand',
    positionOffset: [0, 0.02, 0.03],
    rotationOffset: [Math.PI * 0.35, 0, 0],
    scale: 1,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  'bilis-de-dragao': {
    boneName: 'LeftHand',
    positionOffset: [0, 0.01, 0.04],
    rotationOffset: [0, 0, 0],
    scale: 0.85,
    handedness: 'either',
    visibleWhenEquipped: true,
  },
  agua: {
    boneName: 'Hips',
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  macas: {
    boneName: 'Hips',
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  'carne-seca': {
    boneName: 'Hips',
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  pao: {
    boneName: 'Hips',
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
  suprimentos: {
    boneName: 'Hips',
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: 'body',
    visibleWhenEquipped: false,
  },
}

/** Ajustes finos específicos por personagem (ex.: Samson mais compacto, Baldric cajado). */
export const CHARACTER_EQUIPMENT_OVERRIDES: Readonly<
  Record<string, Readonly<Partial<Record<EquipmentAssetId, Partial<EquipmentAttachmentConfig>>>>>
> = {
  samson: {
    martelo: { scale: 0.92, positionOffset: [0, 0.01, 0.02] },
    machado: { scale: 0.9, positionOffset: [0, 0.01, 0.02] },
  },
  silas: {
    'arco-longo': { boneName: 'LeftHand', scale: 1.02 },
    'arco-curto': { boneName: 'LeftHand', scale: 1 },
  },
}

export function resolveEquipmentAttachment(
  characterId: string,
  equipmentId: EquipmentAssetId,
  slotIndex = 0,
): EquipmentAttachmentConfig {
  const base = DEFAULT_EQUIPMENT_ATTACHMENTS[equipmentId]
  const override = CHARACTER_EQUIPMENT_OVERRIDES[characterId.toLowerCase()]?.[equipmentId]
  const merged: EquipmentAttachmentConfig = override ? { ...base, ...override } : base

  // Se o item puder ir em qualquer mão e estiver no 2º slot (mão esquerda), direciona para LeftHand
  if (merged.handedness === 'either' && slotIndex === 1) {
    return {
      ...merged,
      boneName: 'LeftHand',
    }
  }
  return merged
}
