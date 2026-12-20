export type AssetCategory =
  | 'hero'
  | 'enemy'
  | 'enemy_variant'
  | 'animation'
  | 'piece'
  | 'equipment'
  | 'environment'

export interface AssetManifestEntry {
  readonly id: string
  /** Caminho relativo à pasta previews/ (ex: "herois/silas.glb") */
  readonly path: string
  readonly category: AssetCategory
  readonly scale: number
  readonly rotationY: number
  readonly yOffset: number
  readonly animationPath?: string
  /** Nomes dos objetos de apresentação soltos no GLB que devem ser ocultados ao carregar */
  readonly presentationNodes?: readonly string[]
  /** Nome do nó da base embutida no GLB (ex: "Base") */
  readonly baseNodeName?: string
  readonly equipmentNodes?: readonly string[]
  readonly variants?: readonly string[]
  readonly fallbackId?: string
  readonly heightMeters?: number
}

/**
 * Resolve o URL completo de um asset em previews/, respeitando import.meta.env.BASE_URL
 * (funciona em dev, build, Docker e subpaths configuráveis).
 */
export function resolveAssetUrl(relativePreviewPath: string, baseUrl?: string): string {
  const rawBase =
    baseUrl ??
    (typeof import.meta !== 'undefined' &&
    typeof (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL === 'string'
      ? (import.meta as { env?: { BASE_URL?: string } }).env!.BASE_URL!
      : '/')
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`
  const cleanedRel = relativePreviewPath.replace(/^\/+/, '').replace(/^previews\//, '')
  return `${normalizedBase}previews/${cleanedRel}`
}

/** Escala uniforme para os 6 heróis em unidades do tabuleiro (calibrada para DEFAULT_TILE_SIZE = 5, ~0.75–0.83 u). */
export const HERO_BOARD_SCALE = 0.43

/** Escala uniforme para inimigos em unidades do tabuleiro (mantém Abominação 2.52m > Lerdo 1.75m). */
export const ENEMY_BOARD_SCALE = 0.41

export const HERO_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  baldric: {
    id: 'baldric',
    path: 'herois/baldric.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/baldric.glb',
    presentationNodes: ['Espada', 'Cajado'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-baldric',
    heightMeters: 1.82,
  },
  ann: {
    id: 'ann',
    path: 'herois/ann.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/ann.glb',
    presentationNodes: ['Espada', 'Espada_2'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-ann',
    heightMeters: 1.76,
  },
  silas: {
    id: 'silas',
    path: 'herois/silas.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/silas.glb',
    presentationNodes: ['Espada', 'Arco', 'Aljava'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-silas',
    heightMeters: 1.92,
  },
  nelly: {
    id: 'nelly',
    path: 'herois/nelly.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/nelly.glb',
    presentationNodes: ['Espada'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-nelly',
    heightMeters: 1.75,
  },
  samson: {
    id: 'samson',
    path: 'herois/samson.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/samson.glb',
    presentationNodes: ['Martelo'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-samson',
    heightMeters: 1.37,
  },
  clovis: {
    id: 'clovis',
    path: 'herois/clovis.glb',
    category: 'hero',
    scale: HERO_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/clovis.glb',
    presentationNodes: ['Espada', 'Espada_2'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand', 'Spine'],
    fallbackId: 'preset-clovis',
    heightMeters: 1.88,
  },
}

export const ENEMY_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  lerdo: {
    id: 'lerdo',
    path: 'inimigos/lerdo.glb',
    category: 'enemy',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/lerdo.glb',
    baseNodeName: 'Base',
    variants: ['lerdo', 'lerdo-guarda', 'lerda-touca', 'lerda-vestido', 'lerdo-tunica'],
    fallbackId: 'walker',
    heightMeters: 1.75,
  },
  'lerdo-guarda': {
    id: 'lerdo-guarda',
    path: 'variantes/lerdo-guarda.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/lerdo-guarda.glb',
    baseNodeName: 'Base',
    fallbackId: 'walker',
    heightMeters: 1.75,
  },
  'lerda-touca': {
    id: 'lerda-touca',
    path: 'variantes/lerda-touca.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/lerda-touca.glb',
    baseNodeName: 'Base',
    fallbackId: 'walker',
    heightMeters: 1.72,
  },
  'lerda-vestido': {
    id: 'lerda-vestido',
    path: 'variantes/lerda-vestido.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/lerda-vestido.glb',
    baseNodeName: 'Base',
    fallbackId: 'walker',
    heightMeters: 1.72,
  },
  'lerdo-tunica': {
    id: 'lerdo-tunica',
    path: 'variantes/lerdo-tunica.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/lerdo-tunica.glb',
    baseNodeName: 'Base',
    fallbackId: 'walker',
    heightMeters: 1.75,
  },
  corredor: {
    id: 'corredor',
    path: 'inimigos/corredor.glb',
    category: 'enemy',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/corredor.glb',
    baseNodeName: 'Base',
    variants: ['corredor', 'corredor-esguio'],
    fallbackId: 'runner',
    heightMeters: 1.5,
  },
  'corredor-esguio': {
    id: 'corredor-esguio',
    path: 'variantes/corredor-esguio.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/corredor-esguio.glb',
    baseNodeName: 'Base',
    fallbackId: 'runner',
    heightMeters: 1.5,
  },
  balofo: {
    id: 'balofo',
    path: 'inimigos/balofo.glb',
    category: 'enemy',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/balofo.glb',
    baseNodeName: 'Base',
    variants: ['balofo', 'balofo-monge'],
    fallbackId: 'fatty',
    heightMeters: 1.89,
  },
  'balofo-monge': {
    id: 'balofo-monge',
    path: 'variantes/balofo-monge.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/balofo-monge.glb',
    baseNodeName: 'Base',
    fallbackId: 'fatty',
    heightMeters: 1.89,
  },
  abominacao: {
    id: 'abominacao',
    path: 'inimigos/abominacao.glb',
    category: 'enemy',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/abominacao.glb',
    baseNodeName: 'Base',
    variants: ['abominacao', 'aberracao'],
    fallbackId: 'abomination',
    heightMeters: 2.52,
  },
  aberracao: {
    id: 'aberracao',
    path: 'inimigos/aberracao.glb',
    category: 'enemy_variant',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/aberracao.glb',
    baseNodeName: 'Base',
    fallbackId: 'abomination',
    heightMeters: 2.53,
  },
  necromante: {
    id: 'necromante',
    path: 'inimigos/necromante.glb',
    category: 'enemy',
    scale: ENEMY_BOARD_SCALE,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/necromante.glb',
    presentationNodes: ['Cajado', 'Caveira'],
    baseNodeName: 'Base',
    equipmentNodes: ['RightHand', 'LeftHand'],
    fallbackId: 'necromancer',
    heightMeters: 1.88,
  },
}

export const PIECE_MANIFEST: Readonly<Record<string, AssetManifestEntry>> = {
  'porta-neutra-fechada': {
    id: 'porta-neutra-fechada',
    path: 'pecas/porta-neutra-fechada.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/porta.glb',
    fallbackId: 'door-procedural',
  },
  'porta-neutra-aberta': {
    id: 'porta-neutra-aberta',
    path: 'pecas/porta-neutra-aberta.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'door-procedural',
  },
  'porta-azul-fechada': {
    id: 'porta-azul-fechada',
    path: 'pecas/porta-azul-fechada.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/porta.glb',
    fallbackId: 'door-procedural',
  },
  'porta-azul-aberta': {
    id: 'porta-azul-aberta',
    path: 'pecas/porta-azul-aberta.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'door-procedural',
  },
  'porta-verde-fechada': {
    id: 'porta-verde-fechada',
    path: 'pecas/porta-verde-fechada.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/porta.glb',
    fallbackId: 'door-procedural',
  },
  'porta-verde-aberta': {
    id: 'porta-verde-aberta',
    path: 'pecas/porta-verde-aberta.glb',
    category: 'piece',
    scale: 0.46,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'door-procedural',
  },
  'cripta-amarela-fechada': {
    id: 'cripta-amarela-fechada',
    path: 'pecas/cripta-amarela-fechada.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/cripta.glb',
    fallbackId: 'crypt-procedural',
  },
  'cripta-amarela-aberta': {
    id: 'cripta-amarela-aberta',
    path: 'pecas/cripta-amarela-aberta.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'crypt-procedural',
  },
  'cripta-violeta-fechada': {
    id: 'cripta-violeta-fechada',
    path: 'pecas/cripta-violeta-fechada.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0,
    animationPath: 'animacoes/cripta.glb',
    fallbackId: 'crypt-procedural',
  },
  'cripta-violeta-aberta': {
    id: 'cripta-violeta-aberta',
    path: 'pecas/cripta-violeta-aberta.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'crypt-procedural',
  },
  'surgimento-vermelho': {
    id: 'surgimento-vermelho',
    path: 'pecas/surgimento-vermelho.glb',
    category: 'piece',
    scale: 0.56,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'surgimento-azul': {
    id: 'surgimento-azul',
    path: 'pecas/surgimento-azul.glb',
    category: 'piece',
    scale: 0.56,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'surgimento-verde': {
    id: 'surgimento-verde',
    path: 'pecas/surgimento-verde.glb',
    category: 'piece',
    scale: 0.56,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-azul': {
    id: 'portal-necromante-azul',
    path: 'pecas/portal-necromante-azul.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-marrom': {
    id: 'portal-necromante-marrom',
    path: 'pecas/portal-necromante-marrom.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-vinho': {
    id: 'portal-necromante-vinho',
    path: 'pecas/portal-necromante-vinho.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-roxo': {
    id: 'portal-necromante-roxo',
    path: 'pecas/portal-necromante-roxo.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-cinza': {
    id: 'portal-necromante-cinza',
    path: 'pecas/portal-necromante-cinza.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'portal-necromante-castanho-claro': {
    id: 'portal-necromante-castanho-claro',
    path: 'pecas/portal-necromante-castanho-claro.glb',
    category: 'piece',
    scale: 0.58,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'spawn-procedural',
  },
  'objetivo-vermelho': {
    id: 'objetivo-vermelho',
    path: 'pecas/objetivo-vermelho.glb',
    category: 'piece',
    scale: 0.6,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'objective-procedural',
  },
  'objetivo-azul': {
    id: 'objetivo-azul',
    path: 'pecas/objetivo-azul.glb',
    category: 'piece',
    scale: 0.6,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'objective-procedural',
  },
  'objetivo-verde': {
    id: 'objetivo-verde',
    path: 'pecas/objetivo-verde.glb',
    category: 'piece',
    scale: 0.6,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'objective-procedural',
  },
  'objetivo-livro-negro': {
    id: 'objetivo-livro-negro',
    path: 'pecas/objetivo-livro-negro.glb',
    category: 'piece',
    scale: 0.9,
    rotationY: 0,
    yOffset: 0.14,
    fallbackId: 'black-book-procedural',
  },
  'farol-vigilia': {
    id: 'farol-vigilia',
    path: 'pecas/farol-vigilia.glb',
    category: 'piece',
    scale: 0.9,
    rotationY: 0,
    yOffset: 0.02,
    fallbackId: 'beacon-procedural',
  },
  'primeiro-jogador': {
    id: 'primeiro-jogador',
    path: 'pecas/primeiro-jogador.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0.015,
  },
  saida: {
    id: 'saida',
    path: 'pecas/saida.glb',
    category: 'piece',
    scale: 0.62,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'exit-procedural',
  },
  barulho: {
    id: 'barulho',
    path: 'pecas/barulho.glb',
    category: 'piece',
    scale: 0.54,
    rotationY: 0,
    yOffset: 0.015,
    fallbackId: 'noise-procedural',
  },
  'acao-gratis': {
    id: 'acao-gratis',
    path: 'pecas/acao-gratis.glb',
    category: 'piece',
    scale: 0.52,
    rotationY: 0,
    yOffset: 0.015,
  },
  apodrecido: {
    id: 'apodrecido',
    path: 'pecas/apodrecido.glb',
    category: 'piece',
    scale: 0.54,
    rotationY: 0,
    yOffset: 0.015,
  },
  'bilis-derramada': {
    id: 'bilis-derramada',
    path: 'pecas/bilis-derramada.glb',
    category: 'piece',
    scale: 0.62,
    rotationY: 0,
    yOffset: 0.015,
  },
  dado: {
    id: 'dado',
    path: 'pecas/dado.glb',
    category: 'piece',
    scale: 1,
    rotationY: 0,
    yOffset: 0,
    fallbackId: 'dice-svg',
  },
}

const EQUIPMENT_IDS = [
  'adaga',
  'agua',
  'arco-curto',
  'arco-longo',
  'armadura-de-couro',
  'armadura-de-placas',
  'besta-de-mao',
  'besta-de-repeticao',
  'besta-orc',
  'besta',
  'bilis-de-dragao',
  'carne-seca',
  'cota-de-malha',
  'escudo',
  'espada-curta',
  'espada-longa',
  'espada',
  'flecha',
  'grimorio-azul',
  'grimorio',
  'macas',
  'machado-duplo',
  'machado',
  'martelo',
  'pao',
  'pergaminho-encantamento',
  'pergaminho-feitico',
  'pergaminho',
  'suprimentos',
  'tocha',
  'virote',
] as const

export type EquipmentAssetId = (typeof EQUIPMENT_IDS)[number]

export const EQUIPMENT_MANIFEST: Readonly<Record<EquipmentAssetId, AssetManifestEntry>> =
  Object.fromEntries(
    EQUIPMENT_IDS.map((id) => [
      id,
      {
        id,
        path: `equipamentos/${id}.glb`,
        category: 'equipment' as const,
        scale: 1,
        rotationY: 0,
        yOffset: 0,
      },
    ]),
  ) as Readonly<Record<EquipmentAssetId, AssetManifestEntry>>

const ENVIRONMENT_IDS = [
  'abrigo',
  'barril',
  'cadeira',
  'caixa',
  'carroca',
  'escombros',
  'estante',
  'mesa',
  'muralha',
  'poco',
  'tumulo',
] as const

export type EnvironmentAssetId = (typeof ENVIRONMENT_IDS)[number]

export const ENVIRONMENT_MANIFEST: Readonly<Record<EnvironmentAssetId, AssetManifestEntry>> =
  Object.fromEntries(
    ENVIRONMENT_IDS.map((id) => [
      id,
      {
        id,
        path: `cenario/${id}.glb`,
        category: 'environment' as const,
        scale: 0.46,
        rotationY: 0,
        yOffset: 0,
      },
    ]),
  ) as Readonly<Record<EnvironmentAssetId, AssetManifestEntry>>

const ANIMATION_IDS = [
  'aberracao',
  'abominacao',
  'ann',
  'baldric',
  'balofo-monge',
  'balofo',
  'clovis',
  'corredor-esguio',
  'corredor',
  'cripta',
  'lerda-touca',
  'lerda-vestido',
  'lerdo-guarda',
  'lerdo-tunica',
  'lerdo',
  'necromante',
  'nelly',
  'porta',
  'samson',
  'silas',
] as const

export type AnimationAssetId = (typeof ANIMATION_IDS)[number]

export const ANIMATION_MANIFEST: Readonly<Record<AnimationAssetId, AssetManifestEntry>> =
  Object.fromEntries(
    ANIMATION_IDS.map((id) => [
      id,
      {
        id: `anim:${id}`,
        path: `animacoes/${id}.glb`,
        category: 'animation' as const,
        scale: 1,
        rotationY: 0,
        yOffset: 0,
      },
    ]),
  ) as Readonly<Record<AnimationAssetId, AssetManifestEntry>>

export const ALL_ASSET_MANIFEST_ENTRIES: readonly AssetManifestEntry[] = [
  ...Object.values(HERO_MANIFEST),
  ...Object.values(ENEMY_MANIFEST),
  ...Object.values(PIECE_MANIFEST),
  ...Object.values(EQUIPMENT_MANIFEST),
  ...Object.values(ENVIRONMENT_MANIFEST),
  ...Object.values(ANIMATION_MANIFEST),
]
