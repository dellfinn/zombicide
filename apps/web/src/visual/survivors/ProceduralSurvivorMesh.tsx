import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import {
  DEFAULT_MINIATURE_BASE_HEIGHT,
  MINIATURE_BASE_Y,
} from './constants'
import type { ProceduralResourcePool } from './proceduralAssets'
import type {
  ResolvedSurvivorVisualFlags,
  SurvivorModelSpec,
} from './types'

export interface ProceduralSurvivorMeshProps {
  readonly model: SurvivorModelSpec
  readonly flags: ResolvedSurvivorVisualFlags
  readonly pool: ProceduralResourcePool
  readonly damageFlash: number
  /** Quando true, renderiza apenas a base circular (útil abaixo de um modelo GLB/GLTF). */
  readonly baseOnly?: boolean
}

interface SurvivorMaterialSet {
  readonly plinth: THREE.MeshStandardMaterial
  readonly baseRing: THREE.MeshStandardMaterial
  readonly baseCap: THREE.MeshStandardMaterial
  readonly primary: THREE.MeshStandardMaterial
  readonly secondary: THREE.MeshStandardMaterial
  readonly accent: THREE.MeshStandardMaterial
  readonly metal: THREE.MeshStandardMaterial
  readonly skin: THREE.MeshStandardMaterial
  readonly cloak: THREE.MeshStandardMaterial
  readonly wood: THREE.MeshStandardMaterial
  readonly dispose: () => void
}

function createMaterialSet(
  model: SurvivorModelSpec,
  baseRingColor: string,
  isDefeated: boolean,
  isExhausted: boolean,
): SurvivorMaterialSet {
  const desat = isDefeated ? 0.55 : isExhausted ? 0.82 : 1
  const tint = (hex: string): THREE.Color => {
    const color = new THREE.Color(hex)
    if (desat < 1) {
      const gray = new THREE.Color('#423f3c')
      color.lerp(gray, 1 - desat)
    }
    return color
  }

  const plinth = new THREE.MeshStandardMaterial({
    color: '#252326',
    roughness: 0.78,
    metalness: 0.35,
  })
  const baseRing = new THREE.MeshStandardMaterial({
    color: baseRingColor,
    emissive: new THREE.Color(baseRingColor),
    emissiveIntensity: isDefeated ? 0.02 : 0.16,
    roughness: 0.45,
    metalness: 0.25,
  })
  const baseCap = new THREE.MeshStandardMaterial({
    color: '#3c3734',
    roughness: 0.88,
    metalness: 0.15,
  })
  const primary = new THREE.MeshStandardMaterial({
    color: tint(model.palette.primary),
    roughness: 0.65,
    metalness: 0.28,
    flatShading: true,
  })
  const secondary = new THREE.MeshStandardMaterial({
    color: tint(model.palette.secondary),
    roughness: 0.82,
    metalness: 0.08,
    flatShading: true,
  })
  const accent = new THREE.MeshStandardMaterial({
    color: tint(model.palette.accent),
    emissive: new THREE.Color(model.palette.accent),
    emissiveIntensity: 0.08,
    roughness: 0.5,
    metalness: 0.2,
    flatShading: true,
  })
  const metal = new THREE.MeshStandardMaterial({
    color: tint(model.palette.metal),
    roughness: 0.35,
    metalness: 0.75,
    flatShading: true,
  })
  const skin = new THREE.MeshStandardMaterial({
    color: tint(model.palette.skin),
    roughness: 0.78,
    metalness: 0.04,
    flatShading: true,
  })
  const cloak = new THREE.MeshStandardMaterial({
    color: tint(model.palette.cloak ?? model.palette.accent),
    roughness: 0.88,
    metalness: 0.05,
    side: THREE.DoubleSide,
    flatShading: true,
  })
  const wood = new THREE.MeshStandardMaterial({
    color: tint('#583a27'),
    roughness: 0.85,
    metalness: 0.06,
    flatShading: true,
  })

  const all = [
    plinth,
    baseRing,
    baseCap,
    primary,
    secondary,
    accent,
    metal,
    skin,
    cloak,
    wood,
  ]

  return {
    plinth,
    baseRing,
    baseCap,
    primary,
    secondary,
    accent,
    metal,
    skin,
    cloak,
    wood,
    dispose: () => {
      for (const mat of all) mat.dispose()
    },
  }
}

/**
 * Miniatura procedural medieval de sobrevivente com base circular apoiada em Y = 0,
 * sombras habilitadas e descarte completo dos materiais no unmount.
 */
export function ProceduralSurvivorMesh({
  model,
  flags,
  pool,
  damageFlash,
  baseOnly = false,
}: ProceduralSurvivorMeshProps) {
  const materials = useMemo(
    () =>
      createMaterialSet(
        model,
        flags.baseRingColor,
        flags.isDefeated,
        flags.isExhausted,
      ),
    [model, flags.baseRingColor, flags.isDefeated, flags.isExhausted],
  )

  useEffect(() => {
    return () => {
      materials.dispose()
    }
  }, [materials])

  useEffect(() => {
    materials.baseRing.emissiveIntensity = Math.max(
      flags.accentEmissiveIntensity,
      damageFlash * 0.75,
    )
    if (damageFlash > 0.01) {
      materials.primary.emissive.set('#d93829')
      materials.primary.emissiveIntensity = damageFlash * 0.55
    } else {
      materials.primary.emissive.set('#000000')
      materials.primary.emissiveIntensity = 0
    }
  }, [materials, flags.accentEmissiveIntensity, damageFlash])

  const g = pool.geometries
  const plinthH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.56
  const ringH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.34
  const capH = DEFAULT_MINIATURE_BASE_HEIGHT * 0.14

  const plinthY = MINIATURE_BASE_Y + plinthH * 0.5
  const ringY = MINIATURE_BASE_Y + plinthH + ringH * 0.5
  const capY = MINIATURE_BASE_Y + plinthH + ringH + capH * 0.5
  const bodyBaseY = MINIATURE_BASE_Y + DEFAULT_MINIATURE_BASE_HEIGHT

  const isHeavy = model.archetype === 'warrior' || model.archetype === 'smith'
  const hasHood = model.archetype === 'cleric' || model.archetype === 'ranger'
  const hasCloak =
    model.archetype === 'mage' ||
    model.archetype === 'warrior' ||
    model.archetype === 'ranger' ||
    model.archetype === 'cleric'
  const torsoScaleX = isHeavy ? 1.18 : model.archetype === 'duelist' ? 0.88 : 1

  return (
    <group name={`survivor-procedural-${model.modelId}`}>
      {/* Base circular apoiada exatamente em Y = 0 */}
      <mesh
        geometry={g.basePlinth}
        material={materials.plinth}
        position={[0, plinthY, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={g.baseRing}
        material={materials.baseRing}
        position={[0, ringY, 0]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={g.baseTopCap}
        material={materials.baseCap}
        position={[0, capY, 0]}
        castShadow
        receiveShadow
      />

      {!baseOnly && (
        <group position={[0, bodyBaseY, 0]} scale={[model.modelScale ?? 1, model.modelScale ?? 1, model.modelScale ?? 1]}>
          {/* Pernas */}
          <mesh
            geometry={g.leg}
            material={materials.secondary}
            position={[-0.1, 0.18, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={g.leg}
            material={materials.secondary}
            position={[0.1, 0.18, 0]}
            castShadow
            receiveShadow
          />

          {/* Torso e cinto */}
          <mesh
            geometry={g.torso}
            material={materials.primary}
            position={[0, 0.56, 0]}
            scale={[torsoScaleX, 1, 0.92]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={g.belt}
            material={materials.wood}
            position={[0, 0.42, 0]}
            scale={[torsoScaleX, 1, 0.94]}
            castShadow
            receiveShadow
          />

          {/* Capa / Manto */}
          {hasCloak && (
            <mesh
              geometry={g.cloak}
              material={materials.cloak}
              position={[0, 0.52, -0.09]}
              rotation={[0.14, 0, 0]}
              castShadow
              receiveShadow
            />
          )}

          {/* Ombreiras */}
          <mesh
            geometry={g.shoulder}
            material={isHeavy ? materials.metal : materials.accent}
            position={[-0.24 * torsoScaleX, 0.74, 0]}
            scale={isHeavy ? [1.2, 1.1, 1.1] : [0.85, 0.85, 0.85]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={g.shoulder}
            material={isHeavy ? materials.metal : materials.accent}
            position={[0.24 * torsoScaleX, 0.74, 0]}
            scale={isHeavy ? [1.2, 1.1, 1.1] : [0.85, 0.85, 0.85]}
            castShadow
            receiveShadow
          />

          {/* Braços */}
          <mesh
            geometry={g.arm}
            material={materials.primary}
            position={[-0.27 * torsoScaleX, 0.58, 0.08]}
            rotation={[0.35, 0, 0.12]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={g.arm}
            material={materials.primary}
            position={[0.27 * torsoScaleX, 0.58, 0.12]}
            rotation={[0.55, 0, -0.12]}
            castShadow
            receiveShadow
          />

          {/* Cabeça */}
          <mesh
            geometry={g.head}
            material={materials.skin}
            position={[0, 0.98, 0.02]}
            castShadow
            receiveShadow
          />

          {/* Capuz ou Elmo */}
          {hasHood && (
            <mesh
              geometry={g.hood}
              material={materials.cloak}
              position={[0, 1.07, -0.03]}
              rotation={[-0.22, 0, 0]}
              castShadow
              receiveShadow
            />
          )}
          {model.archetype === 'warrior' && (
            <>
              <mesh
                geometry={g.visor}
                material={materials.metal}
                position={[0, 0.99, 0.14]}
                castShadow
                receiveShadow
              />
              <mesh
                geometry={g.helmetCrest}
                material={materials.accent}
                position={[0, 1.16, -0.02]}
                castShadow
                receiveShadow
              />
            </>
          )}

          {/* Equipamento / Arma visual */}
          {(model.weapon === 'sword' || model.weapon === 'shield_sword') && (
            <group position={[0.33 * torsoScaleX, 0.62, 0.24]} rotation={[0.22, 0, -0.12]}>
              <mesh
                geometry={g.swordHilt}
                material={materials.wood}
                position={[0, -0.06, 0]}
                castShadow
              />
              <mesh
                geometry={g.swordGuard}
                material={materials.accent}
                position={[0, 0.04, 0]}
                castShadow
              />
              <mesh
                geometry={g.swordBlade}
                material={materials.metal}
                position={[0, 0.42, 0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'shield_sword' && (
            <group position={[-0.34 * torsoScaleX, 0.56, 0.22]} rotation={[Math.PI / 2, 0, 0.35]}>
              <mesh
                geometry={g.shieldBody}
                material={materials.wood}
                castShadow
                receiveShadow
              />
              <mesh
                geometry={g.shieldBoss}
                material={materials.metal}
                position={[0, 0.04, 0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'dagger' && (
            <>
              <mesh
                geometry={g.daggerBlade}
                material={materials.metal}
                position={[0.31, 0.64, 0.24]}
                rotation={[0.7, 0, -0.15]}
                castShadow
              />
              <mesh
                geometry={g.daggerBlade}
                material={materials.metal}
                position={[-0.3, 0.62, 0.22]}
                rotation={[0.65, 0, 0.2]}
                castShadow
              />
            </>
          )}

          {model.weapon === 'staff' && (
            <group position={[0.34, 0.64, 0.22]} rotation={[0.12, 0, -0.08]}>
              <mesh
                geometry={g.staffShaft}
                material={materials.wood}
                castShadow
              />
              <mesh
                geometry={g.staffCrystal}
                material={materials.accent}
                position={[0, 0.72, 0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'hammer' && (
            <group position={[0.36 * torsoScaleX, 0.62, 0.22]} rotation={[0.25, 0, -0.16]}>
              <mesh
                geometry={g.staffShaft}
                material={materials.wood}
                scale={[1.1, 0.68, 1.1]}
                castShadow
              />
              <mesh
                geometry={g.hammerHead}
                material={materials.metal}
                position={[0, 0.46, 0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'bow' && (
            <mesh
              geometry={g.bowArc}
              material={materials.wood}
              position={[-0.31, 0.64, 0.24]}
              rotation={[0, Math.PI / 2, -Math.PI * 0.58]}
              castShadow
            />
          )}
        </group>
      )}
    </group>
  )
}
