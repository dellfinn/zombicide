/**
 * Fonte única de verdade para a escala física do tabuleiro 3D.
 *
 * Para redimensionar os quadrados do tabuleiro em todo o jogo, ajuste apenas
 * `BOARD_TILE_SCALE`:
 * - `1.0` → padrão original (peça 5u, célula 3×3 ≈ 1,67×1,67u)
 * - `1.5` → +50% lado / 2,25× área útil por quadrado (peça 7,5u, célula 3×3 = 2,5×2,5u)
 * - `2.0` → dobro do lado / 4× área útil por quadrado (peça 10u, célula 3×3 ≈ 3,33×3,33u)
 *
 * `REFERENCE_TILE_SIZE` (5u) permanece fixo como unidade de referência na qual
 * miniaturas, alturas arquitetônicas e selos base foram calibrados.
 */
export const REFERENCE_TILE_SIZE = 5;
export const BOARD_TILE_SCALE = 1.5;
export const DEFAULT_TILE_SIZE = REFERENCE_TILE_SIZE * BOARD_TILE_SCALE;
export const DEFAULT_TILE_THICKNESS = 0.16;

/**
 * Razão linear do `tileSize` atual em relação ao `REFERENCE_TILE_SIZE` (5u).
 * Usada em comprimentos, posicionamento e vãos que acompanham exatamente o tamanho da célula.
 */
export function getTileScaleRatio(tileSize: number = DEFAULT_TILE_SIZE): number {
  const safe = Number.isFinite(tileSize) && tileSize > 0 ? tileSize : DEFAULT_TILE_SIZE;
  return safe / REFERENCE_TILE_SIZE;
}

/**
 * Escala arquitetônica suave (`sqrt(ratio)`) para altura/espessura de muros, portas e adereços.
 * Evita que portas e paredes fiquem desproporcionalmente altas ou grossas em relação às
 * miniaturas quando os quadrados do tabuleiro são ampliados (1.0→1.0, 1.5→~1.225, 2.0→~1.414).
 */
export function getArchitecturalScale(tileSize: number = DEFAULT_TILE_SIZE): number {
  return Math.sqrt(getTileScaleRatio(tileSize));
}
