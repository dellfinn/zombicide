import * as THREE from 'three'
import type {
  DisposableTexture,
  FloorCategory,
  FloorDecalManifestEntry,
  FloorTextureManifest,
  FloorVariantManifestEntry,
  MaterialFamily,
  ModularTextureLoadState,
  ModularTextureStateEvent,
} from './contractTypes.ts'

export interface DisposableMaterial {
  dispose(): void
}

export interface FallbackMaterialStyle {
  readonly color: string
  readonly roughness: number
  readonly metalness: number
}

export type PbrTextureChannel = 'albedo' | 'normal' | 'roughness' | 'decal'

export type PbrTextureLoaderFn<TTexture extends DisposableTexture> = (
  url: string,
  channel: PbrTextureChannel,
) => Promise<TTexture>

export interface PbrMaterialFactory<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
> {
  createVariantMaterial(style: FallbackMaterialStyle): TMaterial
  createDecalMaterial(defaultOpacity: number): TMaterial
  applyVariantTexture(
    material: TMaterial,
    channel: 'albedo' | 'normal' | 'roughness',
    texture: TTexture,
  ): void
  applyDecalTexture(material: TMaterial, texture: TTexture, opacity: number): void
}

export interface PbrResourcePoolStats {
  readonly variantCount: number
  readonly decalCount: number
  readonly loadedTextureCount: number
  readonly failedTextureCount: number
  readonly disposedTextureCount: number
  readonly disposedMaterialCount: number
  readonly isDisposed: boolean
}

export interface PbrResourcePool<TMaterial extends DisposableMaterial> {
  getVariantMaterial(
    variantId: string,
    fallbackCategory?: FloorCategory,
    fallbackFamily?: MaterialFamily,
  ): TMaterial
  getDecalMaterial(decalId: string, opacity?: number): TMaterial
  getAssetState(assetKey: string): ModularTextureLoadState
  isDecalLoaded(decalId: string): boolean
  getStats(): PbrResourcePoolStats
  disposeAll(): void
}

export interface CreatePbrResourcePoolOptions<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
> {
  readonly manifest?: FloorTextureManifest
  readonly loadTexture: PbrTextureLoaderFn<TTexture>
  readonly materialFactory: PbrMaterialFactory<TTexture, TMaterial>
  readonly onInvalidate?: () => void
  readonly onStateChange?: (event: ModularTextureStateEvent) => void
}

export interface CreateThreePbrMaterialPoolOptions {
  readonly manifest?: FloorTextureManifest
  readonly anisotropy?: number
  readonly crossOrigin?: string
  readonly onInvalidate?: () => void
  readonly onStateChange?: (event: ModularTextureStateEvent) => void
}

const FALLBACK_BY_FAMILY: Readonly<Record<MaterialFamily, FallbackMaterialStyle>> = {
  cobblestone: { color: '#58534b', roughness: 0.86, metalness: 0.04 },
  'packed-earth': { color: '#5c4e3f', roughness: 0.91, metalness: 0.02 },
  'wood-planks': { color: '#4c3828', roughness: 0.78, metalness: 0.04 },
  'interior-stone': { color: '#52504c', roughness: 0.84, metalness: 0.05 },
  'carved-stone': { color: '#45484f', roughness: 0.8, metalness: 0.08 },
}

const FALLBACK_BY_CATEGORY: Readonly<Record<FloorCategory, FallbackMaterialStyle>> = {
  street: { color: '#58534b', roughness: 0.86, metalness: 0.04 },
  building: { color: '#4f3d2d', roughness: 0.8, metalness: 0.04 },
  corridor: { color: '#534a44', roughness: 0.85, metalness: 0.05 },
  vault: { color: '#43464e', roughness: 0.79, metalness: 0.08 },
  spawn: { color: '#564d44', roughness: 0.88, metalness: 0.04 },
  exit: { color: '#4c4e4a', roughness: 0.76, metalness: 0.08 },
}

const FALLBACK_BY_VARIANT_ID: Readonly<Record<string, FallbackMaterialStyle>> = {
  street_cobble_dry: { color: '#5b554c', roughness: 0.88, metalness: 0.04 },
  street_cobble_moss: { color: '#4c5244', roughness: 0.86, metalness: 0.03 },
  street_cobble_cracked: { color: '#534e47', roughness: 0.89, metalness: 0.04 },
  street_cobble_damp: { color: '#474540', roughness: 0.62, metalness: 0.07 },
  street_earth_gravel: { color: '#5c4e3f', roughness: 0.92, metalness: 0.02 },
  building_wood_dark: { color: '#463324', roughness: 0.78, metalness: 0.04 },
  building_wood_worn: { color: '#56412f', roughness: 0.82, metalness: 0.03 },
  building_stone_flagstone: { color: '#53514d', roughness: 0.84, metalness: 0.05 },
  building_stone_straw: { color: '#5e5543', roughness: 0.88, metalness: 0.03 },
  vault_carved_slate: { color: '#3f444c', roughness: 0.78, metalness: 0.09 },
  corridor_worn_brick: { color: '#5a4740', roughness: 0.86, metalness: 0.04 },
  exit_sanctum_stone: { color: '#51524c', roughness: 0.76, metalness: 0.08 },
}

/**
 * Resolve o estilo procedural medieval sóbrio usado enquanto texturas WebP carregam ou em fallback offline.
 */
export function resolveFallbackMaterialStyle(
  variantId: string,
  category?: FloorCategory,
  family?: MaterialFamily,
): FallbackMaterialStyle {
  if (variantId in FALLBACK_BY_VARIANT_ID) {
    return FALLBACK_BY_VARIANT_ID[variantId]
  }
  if (family && family in FALLBACK_BY_FAMILY) {
    return FALLBACK_BY_FAMILY[family]
  }
  if (category && category in FALLBACK_BY_CATEGORY) {
    return FALLBACK_BY_CATEGORY[category]
  }
  return FALLBACK_BY_CATEGORY.street
}

/**
 * Pool genérico de recursos PBR testável em Node sem WebGL.
 * Garante carregamento sob demanda, fallback imediato sem crash e `disposeAll()` sem vazamentos.
 */
export function createPbrResourcePool<
  TTexture extends DisposableTexture,
  TMaterial extends DisposableMaterial,
>(
  options: CreatePbrResourcePoolOptions<TTexture, TMaterial>,
): PbrResourcePool<TMaterial> {
  const { manifest, loadTexture, materialFactory, onInvalidate, onStateChange } = options

  const variantSpecs = new Map<string, FloorVariantManifestEntry>()
  const decalSpecs = new Map<string, FloorDecalManifestEntry>()

  if (manifest) {
    for (const v of manifest.variants) {
      variantSpecs.set(v.id, v)
    }
    for (const d of manifest.decals) {
      decalSpecs.set(d.id, d)
    }
  }

  const variantMaterials = new Map<string, TMaterial>()
  const decalMaterials = new Map<string, TMaterial>()
  const texturesByUrl = new Map<string, TTexture>()
  const pendingLoads = new Set<string>()
  const assetStates = new Map<string, ModularTextureLoadState>()
  const loadedDecals = new Set<string>()

  let disposed = false
  let loadedTextureCount = 0
  let failedTextureCount = 0
  let disposedTextureCount = 0
  let disposedMaterialCount = 0

  function emitState(
    assetKey: string,
    assetType: 'variant' | 'decal',
    state: ModularTextureLoadState,
    error?: string,
  ): void {
    assetStates.set(assetKey, state)
    onStateChange?.({
      assetKey,
      assetType,
      state,
      ...(error ? { error } : {}),
    })
  }

  function loadAndAttachVariant(
    variantId: string,
    spec: FloorVariantManifestEntry,
    material: TMaterial,
  ): void {
    const channels: readonly (readonly ['albedo' | 'normal' | 'roughness', string])[] = [
      ['albedo', spec.albedo],
      ['normal', spec.normal],
      ['roughness', spec.roughness],
    ]

    emitState(variantId, 'variant', 'loading')

    let remaining = channels.length
    let anyLoaded = false
    let firstError: string | undefined

    for (const [channel, url] of channels) {
      if (!url || url.trim() === '') {
        remaining -= 1
        continue
      }

      const existingTexture = texturesByUrl.get(url)
      if (existingTexture) {
        materialFactory.applyVariantTexture(material, channel, existingTexture)
        anyLoaded = true
        remaining -= 1
        continue
      }

      const loadKey = `variant:${variantId}:${channel}:${url}`
      if (pendingLoads.has(loadKey)) {
        remaining -= 1
        continue
      }
      pendingLoads.add(loadKey)

      void loadTexture(url, channel)
        .then(texture => {
          pendingLoads.delete(loadKey)
          if (disposed) {
            texture.dispose()
            disposedTextureCount += 1
            return
          }

          const alreadyStored = texturesByUrl.get(url)
          if (alreadyStored) {
            texture.dispose()
            disposedTextureCount += 1
            materialFactory.applyVariantTexture(material, channel, alreadyStored)
          } else {
            texturesByUrl.set(url, texture)
            loadedTextureCount += 1
            materialFactory.applyVariantTexture(material, channel, texture)
          }

          anyLoaded = true
          remaining -= 1
          if (remaining <= 0) {
            emitState(
              variantId,
              'variant',
              firstError && !anyLoaded ? 'error' : 'loaded',
              firstError && !anyLoaded ? firstError : undefined,
            )
          }
          onInvalidate?.()
        })
        .catch((err: unknown) => {
          pendingLoads.delete(loadKey)
          if (disposed) return

          failedTextureCount += 1
          const message =
            err instanceof Error ? err.message : `Falha ao carregar textura: ${url}`
          if (!firstError) {
            firstError = message
          }
          remaining -= 1
          if (remaining <= 0) {
            emitState(
              variantId,
              'variant',
              anyLoaded ? 'loaded' : 'error',
              anyLoaded ? undefined : firstError,
            )
          }
          onInvalidate?.()
        })
    }

    if (remaining <= 0) {
      emitState(variantId, 'variant', anyLoaded ? 'loaded' : 'fallback')
      onInvalidate?.()
    }
  }

  function loadAndAttachDecal(
    decalId: string,
    spec: FloorDecalManifestEntry,
    material: TMaterial,
    opacity: number,
  ): void {
    const url = spec.albedo
    if (!url || url.trim() === '') {
      emitState(decalId, 'decal', 'fallback')
      return
    }

    const existingTexture = texturesByUrl.get(url)
    if (existingTexture) {
      materialFactory.applyDecalTexture(material, existingTexture, opacity)
      loadedDecals.add(decalId)
      emitState(decalId, 'decal', 'loaded')
      onInvalidate?.()
      return
    }

    emitState(decalId, 'decal', 'loading')
    const loadKey = `decal:${decalId}:${url}`
    if (pendingLoads.has(loadKey)) return
    pendingLoads.add(loadKey)

    void loadTexture(url, 'decal')
      .then(texture => {
        pendingLoads.delete(loadKey)
        if (disposed) {
          texture.dispose()
          disposedTextureCount += 1
          return
        }

        const alreadyStored = texturesByUrl.get(url)
        if (alreadyStored) {
          texture.dispose()
          disposedTextureCount += 1
          materialFactory.applyDecalTexture(material, alreadyStored, opacity)
        } else {
          texturesByUrl.set(url, texture)
          loadedTextureCount += 1
          materialFactory.applyDecalTexture(material, texture, opacity)
        }

        loadedDecals.add(decalId)
        emitState(decalId, 'decal', 'loaded')
        onInvalidate?.()
      })
      .catch((err: unknown) => {
        pendingLoads.delete(loadKey)
        if (disposed) return

        failedTextureCount += 1
        const message =
          err instanceof Error ? err.message : `Falha ao carregar decalque: ${url}`
        emitState(decalId, 'decal', 'error', message)
        onInvalidate?.()
      })
  }

  return {
    getVariantMaterial(
      variantId: string,
      fallbackCategory?: FloorCategory,
      fallbackFamily?: MaterialFamily,
    ): TMaterial {
      const existing = variantMaterials.get(variantId)
      if (existing) return existing

      const spec = variantSpecs.get(variantId)
      const style = resolveFallbackMaterialStyle(
        variantId,
        spec?.category ?? fallbackCategory,
        spec?.materialFamily ?? fallbackFamily,
      )
      const material = materialFactory.createVariantMaterial(style)
      variantMaterials.set(variantId, material)

      if (spec && !disposed) {
        loadAndAttachVariant(variantId, spec, material)
      } else {
        emitState(variantId, 'variant', 'fallback')
      }

      return material
    },

    getDecalMaterial(decalId: string, opacity?: number): TMaterial {
      const spec = decalSpecs.get(decalId)
      const resolvedOpacity = opacity ?? spec?.opacity ?? 0.65
      const cacheKey = `${decalId}@${resolvedOpacity.toFixed(2)}`
      const existing = decalMaterials.get(cacheKey)
      if (existing) return existing

      const material = materialFactory.createDecalMaterial(resolvedOpacity)
      decalMaterials.set(cacheKey, material)

      if (spec && !disposed) {
        loadAndAttachDecal(decalId, spec, material, resolvedOpacity)
      } else {
        emitState(decalId, 'decal', 'fallback')
      }

      return material
    },

    getAssetState(assetKey: string): ModularTextureLoadState {
      return assetStates.get(assetKey) ?? 'idle'
    },

    isDecalLoaded(decalId: string): boolean {
      return loadedDecals.has(decalId)
    },

    getStats(): PbrResourcePoolStats {
      return {
        variantCount: variantMaterials.size,
        decalCount: decalMaterials.size,
        loadedTextureCount,
        failedTextureCount,
        disposedTextureCount,
        disposedMaterialCount,
        isDisposed: disposed,
      }
    },

    disposeAll(): void {
      if (disposed) return
      disposed = true

      for (const texture of texturesByUrl.values()) {
        texture.dispose()
        disposedTextureCount += 1
      }
      texturesByUrl.clear()

      for (const material of variantMaterials.values()) {
        material.dispose()
        disposedMaterialCount += 1
      }
      variantMaterials.clear()

      for (const material of decalMaterials.values()) {
        material.dispose()
        disposedMaterialCount += 1
      }
      decalMaterials.clear()

      loadedDecals.clear()
      pendingLoads.clear()
      assetStates.clear()
    },
  }
}

/**
 * Cria o carregador Three.js com espaço de cor adequado (sRGB para albedo/decal, NoColorSpace
 * para normal/roughness), RepeatWrapping e anisotropia segura.
 */
export function createThreePbrTextureLoader(options?: {
  readonly anisotropy?: number
  readonly crossOrigin?: string
}): PbrTextureLoaderFn<THREE.Texture> {
  const anisotropy = Math.max(1, Math.min(16, Math.floor(options?.anisotropy ?? 8)))
  const crossOrigin = options?.crossOrigin ?? 'anonymous'

  return (url: string, channel: PbrTextureChannel): Promise<THREE.Texture> =>
    new Promise((resolve, reject) => {
      const loader = new THREE.TextureLoader()
      loader.setCrossOrigin(crossOrigin)
      loader.load(
        url,
        texture => {
          if (channel === 'albedo' || channel === 'decal') {
            texture.colorSpace = THREE.SRGBColorSpace
          } else {
            texture.colorSpace = THREE.NoColorSpace
          }

          if (channel === 'decal') {
            texture.wrapS = THREE.ClampToEdgeWrapping
            texture.wrapT = THREE.ClampToEdgeWrapping
          } else {
            texture.wrapS = THREE.RepeatWrapping
            texture.wrapT = THREE.RepeatWrapping
          }

          texture.minFilter = THREE.LinearMipmapLinearFilter
          texture.magFilter = THREE.LinearFilter
          texture.anisotropy = anisotropy
          texture.generateMipmaps = true
          texture.needsUpdate = true
          resolve(texture)
        },
        undefined,
        err => {
          const message =
            err instanceof Error
              ? err.message
              : `Falha ao carregar textura PBR: ${url}`
          reject(new Error(message))
        },
      )
    })
}

const THREE_MATERIAL_FACTORY: PbrMaterialFactory<
  THREE.Texture,
  THREE.MeshStandardMaterial
> = {
  createVariantMaterial(style: FallbackMaterialStyle): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color: style.color,
      roughness: style.roughness,
      metalness: style.metalness,
    })
  },

  createDecalMaterial(_defaultOpacity: number): THREE.MeshStandardMaterial {
    // Inicia com opacity = 0 até a textura alpha carregar, evitando retângulos sólidos no fallback offline
    return new THREE.MeshStandardMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      roughness: 0.82,
      metalness: 0.04,
    })
  },

  applyVariantTexture(
    material: THREE.MeshStandardMaterial,
    channel: 'albedo' | 'normal' | 'roughness',
    texture: THREE.Texture,
  ): void {
    if (channel === 'albedo') {
      material.map = texture
      material.color.set('#ffffff')
    } else if (channel === 'normal') {
      material.normalMap = texture
      material.normalScale.set(0.85, 0.85)
    } else if (channel === 'roughness') {
      material.roughnessMap = texture
      material.roughness = 1.0
    }
    material.needsUpdate = true
  },

  applyDecalTexture(
    material: THREE.MeshStandardMaterial,
    texture: THREE.Texture,
    opacity: number,
  ): void {
    material.map = texture
    material.opacity = opacity
    material.needsUpdate = true
  },
}

/**
 * Pool PBR pronto para uso em React Three Fiber (`THREE.MeshStandardMaterial`).
 */
export function createThreePbrMaterialPool(
  options?: CreateThreePbrMaterialPoolOptions,
): PbrResourcePool<THREE.MeshStandardMaterial> {
  return createPbrResourcePool<THREE.Texture, THREE.MeshStandardMaterial>({
    manifest: options?.manifest,
    loadTexture: createThreePbrTextureLoader({
      anisotropy: options?.anisotropy,
      crossOrigin: options?.crossOrigin,
    }),
    materialFactory: THREE_MATERIAL_FACTORY,
    onInvalidate: options?.onInvalidate,
    onStateChange: options?.onStateChange,
  })
}
