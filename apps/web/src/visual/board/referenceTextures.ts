import tile1R from '../../../../../references/map/1R_BP.webp'
import tile1V from '../../../../../references/map/BP-tile-1V-349x282.webp'
import tile2R from '../../../../../references/map/BP-tile-2R-349x282.webp'
import tile3R from '../../../../../references/map/85f8061d5d22f9ce47e444469fb684d4.jpg'
import tile5R from '../../../../../references/map/5e5e1380faa77fd9c7ccda74223a91ff.jpg'
import tile6R from '../../../../../references/map/BP-tile-6R-349x282.webp'

/**
 * URLs resolvidas pelo Vite para as 6 faces realmente presentes em `references/map/`.
 * Faces sem referência (`4V`, `7V`, `8R`, `8V`, `9R`, `9V`, etc.) permanecem ausentes (`null`)
 * até que o usuário forneça suas próprias imagens.
 */
export const DEFAULT_REFERENCE_TEXTURES: Readonly<Record<string, string>> = {
  '1R': tile1R,
  '1V': tile1V,
  '2R': tile2R,
  '3R': tile3R,
  '5R': tile5R,
  '6R': tile6R,
}

/**
 * Mescla as referências padrão com eventuais faces extras importadas pelo usuário (offline-first).
 */
export function resolveReferenceTextures(
  extras?: Readonly<Record<string, string | null>>,
): Readonly<Record<string, string | null>> {
  if (!extras) return DEFAULT_REFERENCE_TEXTURES
  return {
    ...DEFAULT_REFERENCE_TEXTURES,
    ...extras,
  }
}
