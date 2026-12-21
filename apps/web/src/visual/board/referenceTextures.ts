import { REFERENCE_TEXTURES_PART_A } from "./referenceTexturesA";
import { REFERENCE_TEXTURES_PART_B } from "./referenceTexturesB";

export const LOCAL_REFERENCE_TEXTURES: Readonly<Record<string, string>> = {};

/**
 * URLs resolvidas pelo Vite para todas as 18 faces oficiais completas (500×500)
 * em `references/map/tiles/`.
 */
export const DEFAULT_REFERENCE_TEXTURES: Readonly<Record<string, string>> = {
  ...REFERENCE_TEXTURES_PART_A,
  ...REFERENCE_TEXTURES_PART_B,
};

/**
 * Mescla as referências padrão com eventuais faces extras importadas pelo usuário (offline-first).
 */
export function resolveReferenceTextures(
  extras?: Readonly<Record<string, string | null>>,
): Readonly<Record<string, string | null>> {
  if (!extras) return DEFAULT_REFERENCE_TEXTURES;
  return {
    ...DEFAULT_REFERENCE_TEXTURES,
    ...extras,
  };
}
