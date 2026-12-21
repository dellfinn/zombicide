import type { EquipmentAssetId } from "../assets/assetManifest.ts";

export type SkeletonBoneName =
  | "RightHand"
  | "LeftHand"
  | "RightHandSocket"
  | "LeftHandSocket"
  | "Chest"
  | "Spine"
  | "Hips"
  | "Head";

export type EquipmentHandedness = "right" | "left" | "either" | "body" | "back";

/**
 * Compatível estruturalmente com `EquipmentStance` do controlador de animações.
 */
export type EquipmentAttachmentStance =
  | "unarmed"
  | "sword_1h"
  | "heavy_2h"
  | "sword_shield"
  | "bow"
  | "crossbow"
  | "magic";

export interface EquipmentAttachmentConfig {
  readonly boneName: SkeletonBoneName;
  readonly positionOffset: readonly [number, number, number];
  readonly rotationOffset: readonly [number, number, number];
  readonly scale: number;
  readonly handedness: EquipmentHandedness;
  /**
   * Armaduras rígidas (couro, placas, cota de malha) ficam como `false` no corpo
   * para evitar clipping na malha do personagem e aparecem na ficha/inventário 3D.
   */
  readonly visibleWhenEquipped: boolean;
}

export interface ResolvedEquippedSlot {
  readonly equipmentId: EquipmentAssetId;
  readonly slotIndex: number;
  readonly config: EquipmentAttachmentConfig;
}

/**
 * Sinais de espelhamento no plano YZ aplicados quando um item `handedness: 'either'`
 * é deslocado para a mão oposta (ex.: segunda adaga ou segunda espada na `LeftHand`).
 */
export const LEFT_HAND_MIRROR = {
  positionSign: [-1, 1, 1] as readonly [number, number, number],
  rotationSign: [1, -1, -1] as readonly [number, number, number],
} as const;

/**
 * Nós de apresentação soltos nos GLBs originais que devem ser ocultados
 * antes do cálculo de bounds e da montagem de equipamentos reais.
 */
export const DEFAULT_PRESENTATION_NODES: Readonly<Record<string, readonly string[]>> = {
  baldric: ["Espada", "Cajado"],
  ann: ["Espada", "Espada_2"],
  silas: ["Espada", "Arco", "Aljava"],
  nelly: ["Espada"],
  samson: ["Martelo"],
  clovis: ["Espada", "Espada_2"],
  necromante: ["Cajado", "Caveira"],
};

/**
 * Encaixes padrão calibrados contra os eixos locais reais de `RightHand` e `LeftHand`
 * dos 6 heróis (`previews/herois/*.glb`, personagem olhando para +Z, +Y para cima).
 *
 * Convenção dos GLBs de equipamento:
 * - Armas corpo a corpo, bestas, pergaminhos, tocha e bilis: empunhadura em (0,0,0), eixo longo/disparo em +Y (topo em +Z nas bestas).
 * - Arcos: empunhadura em (0,0,0), lâminas em ±Y, corda em -X.
 * - Escudo: alça traseira em (0,0,0), face frontal em +Z, topo em +Y.
 */
export const DEFAULT_EQUIPMENT_ATTACHMENTS: Readonly<
  Record<EquipmentAssetId, EquipmentAttachmentConfig>
> = {
  espada: {
    boneName: "RightHand",
    positionOffset: [0.005, 0.025, 0.005],
    rotationOffset: [0.82, -0.1, 1.9],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "espada-curta": {
    boneName: "RightHand",
    positionOffset: [0.005, 0.025, 0.005],
    rotationOffset: [0.82, -0.1, 1.9],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "espada-longa": {
    boneName: "RightHand",
    positionOffset: [0, 0.028, 0.006],
    rotationOffset: [0.76, 0.04, 1.92],
    scale: 1,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  adaga: {
    boneName: "RightHand",
    positionOffset: [0.005, 0.022, 0.005],
    rotationOffset: [0.82, -0.1, 1.9],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  machado: {
    boneName: "RightHand",
    positionOffset: [0.005, 0.025, 0.005],
    rotationOffset: [0.82, -0.1, 1.9],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "machado-duplo": {
    boneName: "RightHand",
    positionOffset: [0, 0.028, 0.006],
    rotationOffset: [0.76, 0.04, 1.92],
    scale: 1.02,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  martelo: {
    boneName: "RightHand",
    positionOffset: [0, 0.028, 0.006],
    rotationOffset: [0.76, 0.04, 1.92],
    scale: 1,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  "arco-curto": {
    boneName: "LeftHand",
    positionOffset: [0, 0.03, 0.008],
    rotationOffset: [2.42, -0.3, -0.84],
    scale: 1,
    handedness: "left",
    visibleWhenEquipped: true,
  },
  "arco-longo": {
    boneName: "LeftHand",
    positionOffset: [0, 0.03, 0.008],
    rotationOffset: [2.42, -0.3, -0.84],
    scale: 1,
    handedness: "left",
    visibleWhenEquipped: true,
  },
  besta: {
    boneName: "RightHand",
    positionOffset: [0, 0.025, 0.008],
    rotationOffset: [1.05, -0.62, 2.05],
    scale: 1,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  "besta-de-mao": {
    boneName: "RightHand",
    positionOffset: [0.004, 0.024, 0.008],
    rotationOffset: [1.05, -0.62, 2.05],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "besta-de-repeticao": {
    boneName: "RightHand",
    positionOffset: [0, 0.025, 0.008],
    rotationOffset: [1.05, -0.62, 2.05],
    scale: 1,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  "besta-orc": {
    boneName: "RightHand",
    positionOffset: [0, 0.025, 0.008],
    rotationOffset: [1.05, -0.62, 2.05],
    scale: 1,
    handedness: "right",
    visibleWhenEquipped: true,
  },
  flecha: {
    boneName: "Spine",
    positionOffset: [0.06, 0.12, -0.14],
    rotationOffset: [0.15, 0, -0.25],
    scale: 0.9,
    handedness: "back",
    visibleWhenEquipped: false,
  },
  virote: {
    boneName: "Hips",
    positionOffset: [0.1, 0, -0.05],
    rotationOffset: [0, 0, 0],
    scale: 0.9,
    handedness: "back",
    visibleWhenEquipped: false,
  },
  escudo: {
    boneName: "LeftHand",
    positionOffset: [-0.012, 0.028, 0.02],
    rotationOffset: [-2.46, 0.85, -1.26],
    scale: 1,
    handedness: "left",
    visibleWhenEquipped: true,
  },
  "armadura-de-couro": {
    boneName: "Chest",
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  "armadura-de-placas": {
    boneName: "Chest",
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  "cota-de-malha": {
    boneName: "Chest",
    positionOffset: [0, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 1,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  grimorio: {
    boneName: "LeftHand",
    positionOffset: [0, 0.035, 0.015],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.92,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "grimorio-azul": {
    boneName: "LeftHand",
    positionOffset: [0, 0.035, 0.015],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.92,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  pergaminho: {
    boneName: "LeftHand",
    positionOffset: [0, 0.03, 0.012],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.9,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "pergaminho-feitico": {
    boneName: "LeftHand",
    positionOffset: [0, 0.03, 0.012],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.92,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "pergaminho-encantamento": {
    boneName: "LeftHand",
    positionOffset: [0, 0.03, 0.012],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.92,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  tocha: {
    boneName: "LeftHand",
    positionOffset: [0, 0.028, 0.006],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 1,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  "bilis-de-dragao": {
    boneName: "LeftHand",
    positionOffset: [0, 0.028, 0.012],
    rotationOffset: [0.7, -0.16, -1.96],
    scale: 0.85,
    handedness: "either",
    visibleWhenEquipped: true,
  },
  agua: {
    boneName: "Hips",
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  macas: {
    boneName: "Hips",
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  "carne-seca": {
    boneName: "Hips",
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  pao: {
    boneName: "Hips",
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: "body",
    visibleWhenEquipped: false,
  },
  suprimentos: {
    boneName: "Hips",
    positionOffset: [0.12, 0, 0],
    rotationOffset: [0, 0, 0],
    scale: 0.8,
    handedness: "body",
    visibleWhenEquipped: false,
  },
};

/**
 * Ajustes calibrados por postura animada (`repouso_*` em `previews/animacoes/*.glb`).
 */
export const STANCE_ATTACHMENT_OVERRIDES: Readonly<
  Partial<
    Record<
      EquipmentAttachmentStance,
      Readonly<Partial<Record<EquipmentAssetId, Partial<EquipmentAttachmentConfig>>>>
    >
  >
> = {
  sword_1h: {
    espada: {
      positionOffset: [0.0291, -0.0081, -0.0174],
      rotationOffset: [-2.4477, 0.7528, 1.0742],
    },
    "espada-curta": {
      positionOffset: [0.0291, -0.0081, -0.0174],
      rotationOffset: [-2.4477, 0.7528, 1.0742],
    },
    adaga: { positionOffset: [-0.04, -0.02, 0.02], rotationOffset: [-2.3455, 0.6772, 0.9457] },
    machado: {
      positionOffset: [0.0291, -0.0081, -0.0174],
      rotationOffset: [-2.4477, 0.7528, 1.0742],
    },
  },
  sword_shield: {
    espada: { positionOffset: [0.005, 0.025, 0.005], rotationOffset: [0.84, -0.39, 1.84] },
    "espada-curta": { positionOffset: [0.005, 0.025, 0.005], rotationOffset: [0.84, -0.39, 1.84] },
    adaga: { positionOffset: [0.005, 0.022, 0.005], rotationOffset: [0.84, -0.39, 1.84] },
    machado: { positionOffset: [0.005, 0.025, 0.005], rotationOffset: [0.84, -0.39, 1.84] },
    escudo: { positionOffset: [-0.012, 0.028, 0.02], rotationOffset: [-0.639, -0.567, -1.577] },
  },
  heavy_2h: {
    "espada-longa": {
      positionOffset: [-0.04, -0.02, -0.04],
      rotationOffset: [-2.1012, 0.6053, 0.9737],
    },
    martelo: { positionOffset: [-0.04, -0.02, -0.04], rotationOffset: [-2.1012, 0.6053, 0.9737] },
    "machado-duplo": {
      positionOffset: [-0.04, -0.02, -0.04],
      rotationOffset: [-2.1012, 0.6053, 0.9737],
    },
  },
  bow: {
    "arco-curto": {
      boneName: "LeftHand",
      positionOffset: [0.008, -0.032, 0.034],
      rotationOffset: [-2.5757, -0.6445, -1.087],
    },
    "arco-longo": {
      boneName: "LeftHand",
      positionOffset: [0.008, -0.032, 0.034],
      rotationOffset: [-2.5757, -0.6445, -1.087],
    },
  },
  crossbow: {
    besta: { positionOffset: [0, 0.025, 0.008], rotationOffset: [-0.334, -1.019, -0.842] },
    "besta-de-mao": {
      positionOffset: [0.004, 0.024, 0.008],
      rotationOffset: [-0.334, -1.019, -0.842],
    },
    "besta-de-repeticao": {
      positionOffset: [0, 0.025, 0.008],
      rotationOffset: [-0.334, -1.019, -0.842],
    },
    "besta-orc": { positionOffset: [0, 0.025, 0.008], rotationOffset: [-0.334, -1.019, -0.842] },
  },
  magic: {
    grimorio: {
      positionOffset: [0.3947, -0.4679, 0.3638],
      rotationOffset: [3.046, -0.5805, 3.12],
      scale: 0.85,
    },
    "grimorio-azul": {
      positionOffset: [0.3947, -0.4679, 0.3638],
      rotationOffset: [3.046, -0.5805, 3.12],
      scale: 0.85,
    },
    pergaminho: { positionOffset: [0, 0.03, 0.012], rotationOffset: [-1.613, -0.364, -1.438] },
    "pergaminho-feitico": {
      positionOffset: [0, 0.03, 0.012],
      rotationOffset: [-1.613, -0.364, -1.438],
    },
    "pergaminho-encantamento": {
      positionOffset: [0, 0.03, 0.012],
      rotationOffset: [-1.613, -0.364, -1.438],
    },
    tocha: { positionOffset: [0, 0.028, 0.006], rotationOffset: [-1.613, -0.364, -1.438] },
    "bilis-de-dragao": {
      positionOffset: [0, 0.028, 0.012],
      rotationOffset: [-1.613, -0.364, -1.438],
    },
  },
};

/**
 * Escala proporcional por personagem calibrada pelas alturas reais dos GLBs
 * (Samson 1.37m, Nelly/Ann 1.76m, Baldric 1.82m, Clovis 1.88m, Silas 1.92m),
 * garantindo que armas longas não arrastem no chão nem atravessem a cabeça.
 */
export const CHARACTER_SCALE_OVERRIDES: Readonly<Record<string, number>> = {
  samson: 0.78,
  ann: 0.95,
  nelly: 0.95,
  baldric: 1,
  clovis: 1,
  silas: 1.02,
};

/**
 * Mantido para compatibilidade com a API pública anterior.
 * Prefira `CHARACTER_SCALE_OVERRIDES` para escala proporcional independente de arma.
 */
export const CHARACTER_EQUIPMENT_OVERRIDES: Readonly<
  Record<string, Readonly<Partial<Record<EquipmentAssetId, Partial<EquipmentAttachmentConfig>>>>>
> = {};

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

function mirrorForOppositeHand(config: EquipmentAttachmentConfig): EquipmentAttachmentConfig {
  return {
    ...config,
    positionOffset: [
      normalizeZero(config.positionOffset[0] * LEFT_HAND_MIRROR.positionSign[0]),
      normalizeZero(config.positionOffset[1] * LEFT_HAND_MIRROR.positionSign[1]),
      normalizeZero(config.positionOffset[2] * LEFT_HAND_MIRROR.positionSign[2]),
    ],
    rotationOffset: [
      normalizeZero(config.rotationOffset[0] * LEFT_HAND_MIRROR.rotationSign[0]),
      normalizeZero(config.rotationOffset[1] * LEFT_HAND_MIRROR.rotationSign[1]),
      normalizeZero(config.rotationOffset[2] * LEFT_HAND_MIRROR.rotationSign[2]),
    ],
  };
}

function applyHandBone(
  config: EquipmentAttachmentConfig,
  targetBone: "RightHand" | "LeftHand",
): EquipmentAttachmentConfig {
  if (config.boneName === targetBone) {
    return config;
  }
  const mirrored = mirrorForOppositeHand(config);
  return {
    ...mirrored,
    boneName: targetBone,
  };
}

const FALLBACK_UNKNOWN_ATTACHMENT: EquipmentAttachmentConfig = {
  boneName: "RightHand",
  positionOffset: [0, 0.02, 0.02],
  rotationOffset: [0, 0, 0],
  scale: 1,
  handedness: "either",
  visibleWhenEquipped: false,
};

export function resolveEquipmentAttachment(
  characterId: string,
  equipmentId: EquipmentAssetId,
  slotIndex = 0,
  stance?: EquipmentAttachmentStance,
): EquipmentAttachmentConfig {
  const characterKey = characterId.toLowerCase();
  const base: EquipmentAttachmentConfig | undefined = DEFAULT_EQUIPMENT_ATTACHMENTS[equipmentId];
  if (base === undefined) {
    return FALLBACK_UNKNOWN_ATTACHMENT;
  }
  const stanceOverride = stance ? STANCE_ATTACHMENT_OVERRIDES[stance]?.[equipmentId] : undefined;
  const charOverride = CHARACTER_EQUIPMENT_OVERRIDES[characterKey]?.[equipmentId];
  const heroScale = CHARACTER_SCALE_OVERRIDES[characterKey] ?? 1;

  const merged: EquipmentAttachmentConfig = {
    ...base,
    ...stanceOverride,
    ...charOverride,
    scale: charOverride?.scale ?? (stanceOverride?.scale ?? base.scale) * heroScale,
  };

  // Se o item puder ir em qualquer mão e estiver no 2º slot (mão esquerda), direciona para LeftHand com espelhamento
  if (merged.handedness === "either" && slotIndex === 1) {
    return applyHandBone(merged, "LeftHand");
  }
  return merged;
}

/**
 * Resolve o loadout completo evitando sobreposição em `RightHand` e `LeftHand`.
 *
 * Passo 1: aloca itens de mão fixa (`left`/`right`) e itens corporais/costas (`body`/`back`).
 * Passo 2: aloca itens flexíveis (`either`) na mão preferida livre, ou na mão oposta espelhada.
 */
export function resolveEquipmentLoadout(
  characterId: string,
  equippedItemIds: readonly EquipmentAssetId[],
  stance?: EquipmentAttachmentStance,
): readonly ResolvedEquippedSlot[] {
  const resolved: Array<ResolvedEquippedSlot | undefined> = Array.from<
    ResolvedEquippedSlot | undefined
  >({ length: equippedItemIds.length });
  const occupiedHands = new Set<"RightHand" | "LeftHand">();

  const baseConfigs = equippedItemIds.map((equipmentId) =>
    resolveEquipmentAttachment(characterId, equipmentId, 0, stance),
  );

  // Passo 1: itens com mão fixa ou não-manuais
  for (let slotIndex = 0; slotIndex < equippedItemIds.length; slotIndex += 1) {
    const equipmentId = equippedItemIds[slotIndex];
    const config = baseConfigs[slotIndex];

    if (!config.visibleWhenEquipped || config.handedness !== "either") {
      resolved[slotIndex] = { equipmentId, slotIndex, config };
      if (
        config.visibleWhenEquipped &&
        (config.boneName === "RightHand" || config.boneName === "LeftHand")
      ) {
        occupiedHands.add(config.boneName);
      }
    }
  }

  // Passo 2: itens flexíveis ('either') sem sobrepor mãos já ocupadas
  for (let slotIndex = 0; slotIndex < equippedItemIds.length; slotIndex += 1) {
    if (resolved[slotIndex] !== undefined) continue;

    const equipmentId = equippedItemIds[slotIndex];
    const config = baseConfigs[slotIndex];
    const preferred: "RightHand" | "LeftHand" =
      config.boneName === "LeftHand" ? "LeftHand" : "RightHand";
    const alternate: "RightHand" | "LeftHand" =
      preferred === "RightHand" ? "LeftHand" : "RightHand";

    let finalConfig: EquipmentAttachmentConfig;
    if (!occupiedHands.has(preferred)) {
      finalConfig = applyHandBone(config, preferred);
      occupiedHands.add(preferred);
    } else if (!occupiedHands.has(alternate)) {
      finalConfig = applyHandBone(config, alternate);
      occupiedHands.add(alternate);
    } else {
      // Fallback defensivo caso mais de 2 itens de mão visíveis sejam enviados
      finalConfig = {
        ...config,
        boneName: "Spine",
      };
    }

    resolved[slotIndex] = { equipmentId, slotIndex, config: finalConfig };
  }

  return resolved.filter((slot): slot is ResolvedEquippedSlot => slot !== undefined);
}
