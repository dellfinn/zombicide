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
  readonly hair: THREE.MeshStandardMaterial
  readonly linen: THREE.MeshStandardMaterial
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
  })
  const secondary = new THREE.MeshStandardMaterial({
    color: tint(model.palette.secondary),
    roughness: 0.82,
    metalness: 0.08,
  })
  const accent = new THREE.MeshStandardMaterial({
    color: tint(model.palette.accent),
    emissive: new THREE.Color(model.palette.accent),
    emissiveIntensity: 0.08,
    roughness: 0.5,
    metalness: 0.2,
  })
  const metal = new THREE.MeshStandardMaterial({
    color: tint(model.palette.metal),
    roughness: 0.35,
    metalness: 0.52,
  })
  const skin = new THREE.MeshStandardMaterial({
    color: tint(model.palette.skin),
    roughness: 0.78,
    metalness: 0.04,
  })
  const cloak = new THREE.MeshStandardMaterial({
    color: tint(model.palette.cloak ?? model.palette.accent),
    roughness: 0.88,
    metalness: 0.05,
    side: THREE.DoubleSide,
  })
  const wood = new THREE.MeshStandardMaterial({
    color: tint('#583a27'),
    roughness: 0.85,
    metalness: 0.06,
  })

  const hairColor=model.archetype==='smith'||model.archetype==='mage'?'#b8ab98':
    model.archetype==='duelist'||model.archetype==='ranger'?'#9b4d36':'#533328'
  const hair=new THREE.MeshStandardMaterial({color:tint(hairColor),roughness:.91})
  const linen=new THREE.MeshStandardMaterial({color:tint('#d8c8a8'),roughness:.94})
  const all = [hair, linen,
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
    hair,
    linen,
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
  const isSilas = model.modelId === 'preset-silas'
  const hasHood = model.archetype === 'cleric' || (model.archetype === 'ranger' && !isSilas)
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
          {/* Contrapposto: botas, canelas e coxas em volumes sobrepostos. */}
          {[-1,1].map(side=>{
            const x=side*.118, z=side*.055
            return <group key={side} position={[x,0,z]} rotation={[side*.09,side*.19,side*.09]}>
              <mesh geometry={g.boot} material={materials.wood} position={[0,.056,.036]} scale={[.076,.055,.135]} castShadow/>
              <mesh geometry={g.leg} material={materials.secondary} position={[0,.246,-.022]} scale={[1,1.22,.98]} castShadow/>
              <mesh geometry={g.leg} material={isHeavy?materials.metal:materials.wood} position={[0,.142,.02]} scale={[1.18,.62,1.07]} castShadow/>
              {isHeavy && <mesh geometry={g.detail} material={materials.metal} position={[0,.245,.055]} scale={[.067,.055,.03]} castShadow/>}
            </group>
          })}
          {hasCloak && <mesh geometry={g.cloak} material={materials.cloak} position={[.014,.47,-.045]}
            scale={[torsoScaleX,1,1]} rotation={[.09,.10,-.055]} castShadow receiveShadow/>}

          {/* Peito modelado, cinturão utilitário e tiras de couro. */}
          <mesh geometry={g.torso} material={materials.primary} position={[0,.565,0]} scale={[torsoScaleX,1,.81]} castShadow receiveShadow/>
          <mesh geometry={g.belt} material={materials.wood} position={[0,.427,0]} scale={[torsoScaleX,1,.84]} castShadow/>
          <mesh geometry={g.pin} material={materials.accent} position={[0,.43,.135]} rotation={[Math.PI/2,0,0]}/>
          <mesh geometry={g.detail} material={materials.wood} position={[.122*torsoScaleX,.393,.086]} scale={[.048,.059,.036]} castShadow/>
          {isHeavy && [.50,.55,.60].map(y=><mesh key={y} geometry={g.detail} material={materials.metal}
            position={[0,y,.095]} scale={[.15*torsoScaleX,.052,.061]} castShadow/>)}
          <mesh geometry={g.strap} material={materials.wood} position={[0,.585,.148]} rotation={[0,0,-.55]} castShadow/>
          {(model.archetype==='duelist'||model.archetype==='cleric') && [-1,1].map(side=><mesh key={side}
            geometry={g.detail} material={model.archetype==='duelist'?materials.linen:materials.cloak}
            position={[side*.104,.357,.088]} rotation={[0,0,side*.38]} scale={[.077,.14,.055]} castShadow/>)}
          {(model.archetype==='cleric'||model.archetype==='mage') && [-1,1].map(side=><mesh key={side}
            geometry={g.detail} material={materials.linen} position={[side*.07,.77,.088]}
            rotation={[0,0,side*.46]} scale={[.105,.035,.067]} castShadow/>)}

          {/* Braços articulados em poses diferentes. Punhos alinham-se aos acessórios. */}
          {[-1,1].map(side=>{
            const x=side*.193*torsoScaleX
            const sleeve=model.archetype==='duelist'?materials.linen:
              model.archetype==='smith'?materials.skin:materials.primary
            return <group key={side} position={[x,.722,.01]}>
              <mesh geometry={g.shoulder} material={isHeavy?materials.metal:sleeve}
                position={[side*.014,.014,.005]} scale={isHeavy?[.102,.077,.098]:[.073,.056,.071]} rotation={[0,side*.14,-side*.24]} castShadow/>
              {isHeavy && <mesh geometry={g.shoulder} material={materials.primary}
                position={[side*.038,-.034,.002]} scale={[.084,.064,.085]} rotation={[0,0,-side*.24]} castShadow/>}
              <mesh geometry={g.arm} material={sleeve} position={[side*.043,-.098,.031]} rotation={[-.23,0,side*.22]} castShadow/>
              <mesh geometry={g.arm} material={isHeavy?materials.metal:materials.wood} position={[side*.072,-.174,.12]}
                rotation={[-.94,0,side*.18]} scale={[.84,.88,.93]} castShadow/>
              <mesh geometry={g.detail} material={materials.skin} position={[side*.076,-.212,.192]} scale={[.046,.045,.048]} castShadow/>
            </group>
          })}

          {/* Rosto oval com nariz, olhos e volumes de cabelo / barba. */}
          <mesh geometry={g.head} material={materials.skin} position={[0,.921,.018]} scale={[.83,1.08,.81]} castShadow/>
          <mesh geometry={g.detail} material={materials.skin} position={[0,.917,.12]} scale={[.025,.035,.027]} castShadow/>
          {[-1,1].map(side=><mesh key={side} geometry={g.detail} material={materials.wood}
            position={[side*.036,.951,.111]} scale={[.016,.007,.009]}/>)}
          {hasHood
            ? <mesh geometry={g.hood} material={materials.cloak} position={[0,.967,-.019]} scale={[.91,1.11,.91]} castShadow/>
            : <mesh geometry={g.head} material={materials.hair} position={[0,.972,-.031]} scale={[.93,.86,1.01]} castShadow/>}
          {!hasHood && model.archetype!=='smith' &&
            <mesh geometry={g.detail} material={materials.hair} position={[-.027,1.028,.072]}
              rotation={[0,-.22,.31]} scale={[.088,.036,.052]} castShadow/>}
          {!hasHood && model.archetype!=='smith' && [-1,1].map(side=><mesh key={side} geometry={g.fold}
            material={materials.hair} position={[side*.078,.925,-.005]} rotation={[.22,0,side*.18]}
            scale={[1.25,(model.archetype==='duelist'||isSilas)?.93:.60,1.25]} castShadow/>)}
          {isSilas && [-1,1].map(side=><mesh key={side} geometry={g.detail} material={materials.skin}
            position={[side*.097,.954,.004]} rotation={[0,0,-side*.77]} scale={[.015,.046,.019]} castShadow/>)}
          {(model.archetype==='smith'||model.archetype==='mage') && <mesh geometry={g.detail}
            material={materials.hair} position={[0,.831,.107]} rotation={[-.21,0,-.09]}
            scale={[.075,model.archetype==='mage'?.104:.079,.038]} castShadow/>}
          {(model.archetype==='smith'||model.archetype==='mage') && [-1,0,1].map(side=><mesh key={side}
            geometry={g.fold} material={materials.hair} position={[side*.039,.821+(side? .031:0),.126]}
            rotation={[.26,0,side*.18]} scale={[.78,side?.4:.67,.88]} castShadow/>)}

          {/* Equipamento / Arma visual */}
          {(model.weapon === 'sword' || model.weapon === 'shield_sword') && (
            <group position={[0.193 * torsoScaleX + .076, .54, .202]} rotation={[0.13, 0, -.29]}>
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
                position={[0, 0.057, 0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'shield_sword' && (
            <group position={[-0.193 * torsoScaleX - .102, .50, .222]} rotation={[Math.PI / 2, 0, .23]}>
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
                position={[.280,.558,.207]}
                rotation={[0.7, 0, -0.15]}
                castShadow
              />
              <mesh
                geometry={g.daggerBlade}
                material={materials.metal}
                position={[-.276,.56,.20]}
                rotation={[0.65, 0, 0.2]}
                castShadow
              />
            </>
          )}

          {model.weapon === 'staff' && (
            <group position={[.270,.512,.207]} rotation={[.035,0,-.17]}>
              <mesh
                geometry={g.staffShaft}
                material={materials.wood}
                position={[0,.113,0]}
                castShadow
              />
              <mesh
                geometry={g.staffCrystal}
                material={materials.accent}
                position={[0,.781,0]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'hammer' && (
            <group position={[.193*torsoScaleX+.075,.516,.208]} rotation={[.25,0,-.27]}>
              <mesh
                geometry={g.staffShaft}
                material={materials.wood}
                position={[0,.15,0]}
                scale={[1.1,.72,1.1]}
                castShadow
              />
              <mesh
                geometry={g.hammerHead}
                material={materials.metal}
                position={[0,.605,0]}
                rotation={[0,.18,.045]}
                castShadow
              />
            </group>
          )}

          {model.weapon === 'bow' && (
            <>
              <group position={[-.27,.55,.22]} rotation={[0,-.19,.22]}>
                <mesh geometry={g.bowArc} material={materials.wood} position={[-.076,0,0]}
                  rotation={[0,0,-Math.PI*.575]} castShadow/>
                <mesh geometry={g.swordHilt} material={materials.linen} position={[-.148,0,0]}
                  scale={[.12,3.42,.12]} castShadow/>
                <mesh geometry={g.swordHilt} material={materials.accent} position={[.245,0,0]}
                  scale={[.92,.44,.92]} castShadow/>
              </group>
              <group position={[.14,.68,-.154]} rotation={[0,-.35,-.35]}>
                <mesh geometry={g.staffShaft} material={materials.wood} scale={[1.73,.34,1.73]} castShadow/>
                {[-.027,.012,.029].map((x,i)=><mesh key={x} geometry={g.swordHilt} material={materials.linen}
                  position={[x,.18+i*.018,0]} scale={[.21,1.36,.21]} castShadow/>)}
              </group>
            </>
          )}
        </group>
      )}
    </group>
  )
}
