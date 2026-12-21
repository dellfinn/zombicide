/** Rotação local de abertura do nó `Folha` em `porta-*-fechada.glb` (rad). */
export const DOOR_LEAF_OPEN_RAD = -1.59;

/** Rotações locais de abertura dos nós `Alcapao_E` e `Alcapao_D` em `cripta-*-fechada.glb` (rad). */
export const CRYPT_LEFT_LEAF_OPEN_RAD = -1.9;
export const CRYPT_RIGHT_LEAF_OPEN_RAD = 1.9;

/**
 * Rotações Euler [x, y, z] que alinham cada face (1 a 6) de `previews/pecas/dado.glb`
 * voltada para a câmera frontal (+Z), garantindo correspondência exata com o motor.
 */
export const DIE_FACE_ROTATIONS: Readonly<Record<number, readonly [number, number, number]>> = {
  1: [0, 0, 0],
  2: [Math.PI / 2, 0, 0],
  3: [0, -Math.PI / 2, 0],
  4: [0, Math.PI / 2, 0],
  5: [-Math.PI / 2, 0, 0],
  6: [Math.PI, 0, 0],
};

export function getDieTargetRotation(faceValue: number): readonly [number, number, number] {
  const clamped = Math.max(1, Math.min(6, Math.round(faceValue)));
  return DIE_FACE_ROTATIONS[clamped] ?? DIE_FACE_ROTATIONS[1];
}
