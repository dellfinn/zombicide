import tile1R from '../../../../../references/map/tiles/BP-tile-1R.webp'
import tile1V from '../../../../../references/map/tiles/BP-tile-1V.webp'
import tile2R from '../../../../../references/map/tiles/BP-tile-2R.webp'
import tile2V from '../../../../../references/map/tiles/BP-tile-2V.webp'
import tile3R from '../../../../../references/map/tiles/BP-tile-3R.webp'
import tile3V from '../../../../../references/map/tiles/BP-tile-3V.webp'
import tile4R from '../../../../../references/map/tiles/BP-tile-4R.webp'
import tile4V from '../../../../../references/map/tiles/BP-tile-4V.webp'
import tile5R from '../../../../../references/map/tiles/BP-tile-5R.webp'
import tile5V from '../../../../../references/map/tiles/BP-tile-5V.webp'
import tile6R from '../../../../../references/map/tiles/BP-tile-6R.webp'
import tile6V from '../../../../../references/map/tiles/BP-tile-6V.webp'
import tile7R from '../../../../../references/map/tiles/BP-tile-7R.webp'
import tile7V from '../../../../../references/map/tiles/BP-tile-7V.webp'
import tile8R from '../../../../../references/map/tiles/BP-tile-8R.webp'
import tile8V from '../../../../../references/map/tiles/BP-tile-8V.webp'
import tile9R from '../../../../../references/map/tiles/BP-tile-9R.webp'
import tile9V from '../../../../../references/map/tiles/BP-tile-9V.webp'

export const LOCAL_REFERENCE_TEXTURES: Readonly<Record<string, string>> = {}

/**
 * URLs resolvidas pelo Vite para todas as 18 faces oficiais completas (500×500)
 * em `references/map/tiles/`.
 */
export const DEFAULT_REFERENCE_TEXTURES: Readonly<Record<string, string>> = {
  '1R': tile1R,
  '1V': tile1V,
  '2R': tile2R,
  '2V': tile2V,
  '3R': tile3R,
  '3V': tile3V,
  '4R': tile4R,
  '4V': tile4V,
  '5R': tile5R,
  '5V': tile5V,
  '6R': tile6R,
  '6V': tile6V,
  '7R': tile7R,
  '7V': tile7V,
  '8R': tile8R,
  '8V': tile8V,
  '9R': tile9R,
  '9V': tile9V,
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
