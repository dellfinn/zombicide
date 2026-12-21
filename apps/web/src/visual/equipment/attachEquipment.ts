import * as THREE from "three";
import type { EquipmentAttachmentConfig, SkeletonBoneName } from "./attachmentConfig.ts";

const ATTACHED_MARKER_PREFIX = "vigilia-equipped:";
const MIN_SAFE_BONE_SCALE = 1e-5;

function safeScaleComponent(value: number): number {
  const abs = Math.abs(value);
  return Number.isFinite(abs) && abs > MIN_SAFE_BONE_SCALE ? abs : 1;
}

/**
 * Calcula a escala acumulada do osso alvo em relação à raiz do personagem (`characterRoot`),
 * preservando qualquer escala externa aplicada acima de `characterRoot` (como a escala da miniatura no tabuleiro).
 */
function computeBoneScaleRelativeToRoot(
  characterRoot: THREE.Object3D,
  bone: THREE.Object3D,
): THREE.Vector3 {
  characterRoot.updateMatrixWorld(true);
  const rootInverse = characterRoot.matrixWorld.clone().invert();
  const relativeMatrix = rootInverse.multiply(bone.matrixWorld);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const relScale = new THREE.Vector3(1, 1, 1);
  relativeMatrix.decompose(pos, quat, relScale);
  return new THREE.Vector3(
    safeScaleComponent(relScale.x),
    safeScaleComponent(relScale.y),
    safeScaleComponent(relScale.z),
  );
}

/**
 * Oculta objetos de apresentação soltos (armas ao lado do corpo no GLB) e,
 * opcionalmente, a base embutida `Base` para evitar duplicação de base na mesa.
 */
export function prepareCharacterGltfHierarchy(
  root: THREE.Object3D,
  options: {
    readonly presentationNodes?: readonly string[];
    readonly hideBaseNode?: boolean;
    readonly baseNodeName?: string;
  } = {},
): readonly string[] {
  const hidden: string[] = [];
  const namesToHide = new Set<string>(options.presentationNodes ?? []);
  if (
    options.hideBaseNode === true &&
    typeof options.baseNodeName === "string" &&
    options.baseNodeName.length > 0
  ) {
    namesToHide.add(options.baseNodeName);
  }

  root.traverse((node) => {
    if (namesToHide.has(node.name)) {
      node.visible = false;
      hidden.push(node.name);
    }
  });

  return hidden;
}

/**
 * Localiza um osso no esqueleto pelo nome exato ou sufixo normalizado
 * (ex.: `RightHand`, `mixamorigRightHand`, `hand_r`).
 */
export function findSkeletonBone(
  root: THREE.Object3D,
  boneName: SkeletonBoneName,
): THREE.Object3D | null {
  const exact = root.getObjectByName(boneName);
  if (exact) return exact;

  const lowerTarget = boneName.toLowerCase();
  let found: THREE.Object3D | null = null;
  root.traverse((node) => {
    if (found) return;
    const n = node.name.toLowerCase();
    if (n === lowerTarget || n.endsWith(lowerTarget)) {
      found = node;
    }
  });
  return found;
}

/**
 * Remove todos os equipamentos previamente anexados ao esqueleto por este sistema,
 * sem afetar os ossos do esqueleto nem reter referências nos grupos removidos.
 */
export function clearAttachedEquipment(root: THREE.Object3D): void {
  const toRemove: THREE.Object3D[] = [];
  root.traverse((node) => {
    if (node.name.startsWith(ATTACHED_MARKER_PREFIX) && !(node instanceof THREE.Bone)) {
      toRemove.push(node);
    }
  });
  for (const node of toRemove) {
    node.clear();
    node.removeFromParent();
  }
}

/**
 * Anexa um clone de equipamento 3D ao osso configurado do personagem,
 * compensando eventual escala não unitária no osso pai ou na armadura interna
 * para evitar esticar ou exagerar o equipamento.
 * Retorna `false` se o equipamento não deve ser vestido no corpo (ex.: armaduras rígidas)
 * ou se o osso não existir no esqueleto.
 */
export function attachEquipmentToSkeleton(
  characterRoot: THREE.Object3D,
  equipmentScene: THREE.Object3D,
  equipmentId: string,
  config: EquipmentAttachmentConfig,
): boolean {
  if (!config.visibleWhenEquipped) {
    return false;
  }
  const preferredSocket: SkeletonBoneName | null =
    config.boneName === "RightHand"
      ? "RightHandSocket"
      : config.boneName === "LeftHand"
        ? "LeftHandSocket"
        : null;
  const bone =
    (preferredSocket ? findSkeletonBone(characterRoot, preferredSocket) : null) ??
    findSkeletonBone(characterRoot, config.boneName);
  if (!bone) {
    return false;
  }

  const parentRelScale = computeBoneScaleRelativeToRoot(characterRoot, bone);
  const usingPalmSocket =
    preferredSocket !== null && bone.name.toLowerCase().endsWith(preferredSocket.toLowerCase());

  // O grupo `holder` neutraliza a escala não unitária do osso pai ANTES da rotação do equipamento,
  // evitando cisalhamento (shear) quando o osso possui escala não uniforme (ex.: Armature 0.01 ou escala anisotrópica).
  // Quando ancorado no socket da palma (`RightHandSocket`/`LeftHandSocket`), desloca o item na normal da palma
  // (para o vão entre a palma e os dedos curvados) em vez de esmagá-lo nos nós dos dedos.
  const holder = new THREE.Group();
  holder.name = `${ATTACHED_MARKER_PREFIX}${equipmentId}:${config.boneName}`;
  const isLeftSocket = usingPalmSocket && config.boneName === "LeftHand";
  const palmPocketShiftX = usingPalmSocket ? (isLeftSocket ? -0.02 : 0.02) : 0;
  const palmPocketShiftY = usingPalmSocket ? -0.004 : 0;
  const palmPocketShiftZ = usingPalmSocket ? -0.002 : 0;
  const offsetScale = usingPalmSocket ? 0.15 : 1;
  holder.position.set(
    (palmPocketShiftX + config.positionOffset[0] * offsetScale) / parentRelScale.x,
    (palmPocketShiftY + config.positionOffset[1] * offsetScale) / parentRelScale.y,
    (palmPocketShiftZ + config.positionOffset[2] * offsetScale) / parentRelScale.z,
  );
  holder.scale.set(1 / parentRelScale.x, 1 / parentRelScale.y, 1 / parentRelScale.z);

  const pivot = new THREE.Group();
  pivot.name = `${ATTACHED_MARKER_PREFIX}${equipmentId}:pivot`;
  pivot.rotation.set(config.rotationOffset[0], config.rotationOffset[1], config.rotationOffset[2]);
  pivot.scale.setScalar(config.scale);
  pivot.add(equipmentScene);

  holder.add(pivot);
  bone.add(holder);
  return true;
}

/**
 * Encaixa os objetos próprios do Necromante (`Cajado` em `RightHand`, `Caveira` em `LeftHand`)
 * reaproveitando os nós existentes no próprio GLB `previews/inimigos/necromante.glb`.
 */
export function attachNecromancerSignatureProps(root: THREE.Object3D): {
  readonly staffAttached: boolean;
  readonly skullAttached: boolean;
} {
  let staffAttached = false;
  let skullAttached = false;

  const staff = root.getObjectByName("Cajado");
  const rightHand = findSkeletonBone(root, "RightHand");
  if (staff && rightHand) {
    staff.visible = true;
    staff.position.set(0, 0.02, 0.03);
    staff.rotation.set(Math.PI * 0.42, 0, 0);
    rightHand.add(staff);
    staffAttached = true;
  }

  const skull = root.getObjectByName("Caveira");
  const leftHand = findSkeletonBone(root, "LeftHand");
  if (skull && leftHand) {
    skull.visible = true;
    skull.position.set(0, 0.04, 0.05);
    skull.rotation.set(0.15, 0, 0);
    leftHand.add(skull);
    skullAttached = true;
  }

  return { staffAttached, skullAttached };
}
