import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'
import * as THREE from 'three'

import { CharacterAnimationController } from '../AnimationController.ts'
import {
  EQUIPMENT_STANCES,
  resolveClipNameForStance,
  resolveEquipmentStance,
  resolveWeaponClipName,
} from '../stanceResolver.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const REPO_ROOT = path.resolve(__dirname, '../../../../../..')
const ANIM_DIR = path.join(REPO_ROOT, 'previews/animacoes')

const HERO_IDS = ['ann', 'baldric', 'clovis', 'nelly', 'samson', 'silas'] as const
const ZOMBIE_AND_NECRO_IDS = [
  'aberracao',
  'abominacao',
  'balofo',
  'balofo-monge',
  'corredor',
  'corredor-esguio',
  'lerda-touca',
  'lerda-vestido',
  'lerdo',
  'lerdo-guarda',
  'lerdo-tunica',
  'necromante',
] as const

const REQUIRED_BASE_CLIPS = [
  'repouso',
  'andar',
  'correr',
  'atacar',
  'dano',
  'morrer',
  'abrir',
  'magia',
  'beber_pocao',
  'comer',
  'buscar',
] as const

const REQUIRED_WEAPON_CLIPS = [
  'atacar_dagger',
  'atacar_dual_dagger',
  'atacar_great_sword',
  'atacar_axe',
  'atacar_hammer',
  'atacar_bow',
  'atacar_crossbow',
  'atacar_hand_crossbow',
  'atacar_torch',
  'magia_magic',
  'magia_scroll',
] as const

function readGlbAnimations(filePath: string): Array<{
  readonly name: string
  readonly channels: unknown[]
  readonly samplers: unknown[]
}> {
  const readBinarySync = fs.readFileSync as unknown as (p: string) => Uint8Array
  const bytes = readBinarySync(filePath)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  assert.equal(view.getUint32(0, true), 0x46546c67, `GLB inválido: ${filePath}`)
  const jsonLen = view.getUint32(12, true)
  const jsonText = new TextDecoder('utf-8').decode(bytes.subarray(20, 20 + jsonLen))
  const gltf = JSON.parse(jsonText) as {
    animations?: Array<{ name: string; channels: unknown[]; samplers: unknown[] }>
  }
  return gltf.animations ?? []
}

function makeClip(name: string, duration = 0.4): THREE.AnimationClip {
  const track = new THREE.NumberKeyframeTrack('.position[y]', [0, duration], [0, 0.1])
  return new THREE.AnimationClip(name, duration, [track])
}

describe('stanceResolver', () => {
  it('mapeia todos os 31 EquipmentAssetId (incluindo espada-longa, pergaminho-feitico e pergaminho-encantamento) para a postura correta', () => {
    const expected: ReadonlyArray<readonly [string, string]> = [
      // Armas 1M
      ['espada', 'sword_1h'],
      ['espada-curta', 'sword_1h'],
      ['adaga', 'sword_1h'],
      ['machado', 'sword_1h'],
      // Armas pesadas 2M
      ['machado-duplo', 'heavy_2h'],
      ['martelo', 'heavy_2h'],
      ['espada-longa', 'heavy_2h'],
      // Arcos
      ['arco-curto', 'bow'],
      ['arco-longo', 'bow'],
      // Bestas
      ['besta', 'crossbow'],
      ['besta-de-mao', 'crossbow'],
      ['besta-de-repeticao', 'crossbow'],
      ['besta-orc', 'crossbow'],
      // Munição
      ['flecha', 'unarmed'],
      ['virote', 'unarmed'],
      // Escudo
      ['escudo', 'sword_shield'],
      // Armaduras
      ['armadura-de-couro', 'unarmed'],
      ['armadura-de-placas', 'unarmed'],
      ['cota-de-malha', 'unarmed'],
      // Magia / utilitários de mão
      ['grimorio', 'magic'],
      ['grimorio-azul', 'magic'],
      ['pergaminho', 'magic'],
      ['pergaminho-feitico', 'magic'],
      ['pergaminho-encantamento', 'magic'],
      ['tocha', 'magic'],
      ['bilis-de-dragao', 'magic'],
      // Consumíveis
      ['agua', 'unarmed'],
      ['macas', 'unarmed'],
      ['carne-seca', 'unarmed'],
      ['pao', 'unarmed'],
      ['suprimentos', 'unarmed'],
    ]

    assert.equal(expected.length, 31)
    for (const [assetId, expectedStance] of expected) {
      assert.equal(
        resolveEquipmentStance([assetId]),
        expectedStance,
        `EquipmentAssetId "${assetId}" deveria resolver para "${expectedStance}"`,
      )
    }
  })

  it('cobre todas as 32 cartas/IDs de equipamento do baralho base', () => {
    const all32Cards: ReadonlyArray<readonly [string, string]> = [
      ['dagger', 'sword_1h'],
      ['water', 'unarmed'],
      ['short_bow', 'bow'],
      ['longbow', 'bow'],
      ['leather_armor', 'unarmed'],
      ['plate_armor', 'unarmed'],
      ['crossbow', 'crossbow'],
      ['hand_crossbow', 'crossbow'],
      ['repeating_crossbow', 'crossbow'],
      ['orcish_crossbow', 'crossbow'],
      ['dragon_bile', 'magic'],
      ['fireball', 'magic'],
      ['salted_meat', 'unarmed'],
      ['chainmail_armor', 'unarmed'],
      ['healing', 'magic'],
      ['shield', 'sword_shield'],
      ['sword', 'sword_1h'],
      ['short_sword', 'sword_1h'],
      ['mana_blast', 'magic'],
      ['great_sword', 'heavy_2h'],
      ['inferno', 'magic'],
      ['invisibility', 'magic'],
      ['apples', 'unarmed'],
      ['axe', 'sword_1h'],
      ['hammer', 'heavy_2h'],
      ['plenty_of_arrows', 'unarmed'],
      ['plenty_of_bolts', 'unarmed'],
      ['death_strike', 'magic'],
      ['repulse', 'magic'],
      ['lightning_bolt', 'magic'],
      ['torch', 'magic'],
      ['speed', 'magic'],
    ]

    assert.equal(all32Cards.length, 32)
    for (const [cardId, expectedStance] of all32Cards) {
      assert.equal(
        resolveEquipmentStance([cardId]),
        expectedStance,
        `Carta "${cardId}" deveria resolver para "${expectedStance}"`,
      )
    }
  })

  it('respeita precedência em combinações de 2 mãos, entradas vazias, desconhecidas e case-insensitive', () => {
    assert.equal(resolveEquipmentStance(), 'unarmed')
    assert.equal(resolveEquipmentStance(null), 'unarmed')
    assert.equal(resolveEquipmentStance([]), 'unarmed')
    assert.equal(resolveEquipmentStance(['item-desconhecido']), 'unarmed')
    assert.equal(resolveEquipmentStance(['armadura-de-placas']), 'unarmed')
    assert.equal(resolveEquipmentStance(['espada', 'escudo']), 'sword_shield')
    assert.equal(resolveEquipmentStance(['adaga', 'adaga']), 'sword_1h')
    assert.equal(resolveEquipmentStance(['espada-longa', 'tocha']), 'heavy_2h')
    assert.equal(resolveEquipmentStance(['arco-curto', 'flecha']), 'bow')
    assert.equal(resolveEquipmentStance(['ARCO-LONGO', 'escudo']), 'bow')
    assert.equal(resolveEquipmentStance(['BESTA-ORC', 'virote']), 'crossbow')
    assert.equal(resolveEquipmentStance(['martelo', 'tocha']), 'heavy_2h')
    assert.equal(resolveEquipmentStance(['  Grimorio-Azul  ']), 'magic')
    assert.equal(resolveEquipmentStance(['PERGAMINHO-FEITICO']), 'magic')
    assert.equal(resolveEquipmentStance(['pergaminho-encantamento']), 'magic')
    assert.equal(EQUIPMENT_STANCES.length, 7)
  })

  it('resolve clipes na ordem <base>_<stance> -> <base>_sword_1h -> <base> -> fallback', () => {
    const heroClips = [
      'repouso',
      'andar',
      'atacar',
      'repouso_bow',
      'atacar_bow',
      'repouso_sword_1h',
      'atacar_sword_1h',
    ]

    assert.equal(resolveClipNameForStance('IDLE', 'bow', heroClips), 'repouso_bow')
    assert.equal(resolveClipNameForStance('ATTACKING', 'bow', heroClips), 'atacar_bow')
    // Fallback sword_shield -> sword_1h
    assert.equal(
      resolveClipNameForStance('IDLE', 'sword_shield', heroClips),
      'repouso_sword_1h',
    )
    assert.equal(
      resolveClipNameForStance('ATTACKING', 'sword_shield', heroClips),
      'atacar_sword_1h',
    )
    // Fallback sword_shield -> sword_shield quando disponível
    assert.equal(
      resolveClipNameForStance('IDLE', 'sword_shield', [
        ...heroClips,
        'repouso_sword_shield',
      ]),
      'repouso_sword_shield',
    )
    // Fallback para base quando postura não existe
    assert.equal(resolveClipNameForStance('IDLE', 'crossbow', heroClips), 'repouso')
    assert.equal(resolveClipNameForStance('RUNNING', 'bow', heroClips), 'andar')
    assert.equal(resolveClipNameForStance('CASTING', 'magic', heroClips), 'atacar')
    assert.equal(resolveClipNameForStance('OPENING', 'unarmed', heroClips), 'atacar')
    // Sem nenhum clipe
    assert.equal(resolveClipNameForStance('IDLE', 'unarmed', []), null)
    // Apenas clipe arbitrário
    assert.equal(resolveClipNameForStance('IDLE', 'bow', ['custom']), 'custom')
  })

  it('resolveWeaponClipName prioriza clipes específicos de sub-armamento antes de postura e preserva fallback para zumbis', () => {
    const fullHeroClips = [
      ...REQUIRED_BASE_CLIPS,
      ...EQUIPMENT_STANCES.flatMap((s) => [
        `repouso_${s}`,
        `andar_${s}`,
        `correr_${s}`,
        `atacar_${s}`,
      ]),
      ...REQUIRED_WEAPON_CLIPS,
    ]

    assert.equal(resolveWeaponClipName('ATTACKING', ['adaga'], fullHeroClips), 'atacar_dagger')
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['adaga', 'adaga'], fullHeroClips),
      'atacar_dual_dagger',
    )
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['espada-longa'], fullHeroClips),
      'atacar_great_sword',
    )
    assert.equal(resolveWeaponClipName('ATTACKING', ['machado'], fullHeroClips), 'atacar_axe')
    assert.equal(resolveWeaponClipName('ATTACKING', ['martelo'], fullHeroClips), 'atacar_hammer')
    assert.equal(resolveWeaponClipName('ATTACKING', ['arco-longo'], fullHeroClips), 'atacar_bow')
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['besta-de-mao'], fullHeroClips),
      'atacar_hand_crossbow',
    )
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['besta-orc'], fullHeroClips),
      'atacar_crossbow',
    )
    assert.equal(resolveWeaponClipName('ATTACKING', ['tocha'], fullHeroClips), 'atacar_torch')
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['bilis-de-dragao'], fullHeroClips),
      'atacar_torch',
    )
    assert.equal(
      resolveWeaponClipName('CASTING', ['pergaminho-feitico'], fullHeroClips),
      'magia_scroll',
    )
    assert.equal(
      resolveWeaponClipName('CASTING', ['pergaminho-encantamento'], fullHeroClips),
      'magia_scroll',
    )
    assert.equal(resolveWeaponClipName('CASTING', ['grimorio'], fullHeroClips), 'magia_magic')
    assert.equal(resolveWeaponClipName('WALKING', ['espada-longa'], fullHeroClips), 'andar_heavy_2h')
    assert.equal(resolveWeaponClipName('RUNNING', ['arco-curto'], fullHeroClips), 'correr_bow')
    assert.equal(resolveWeaponClipName('IDLE', ['pergaminho-feitico'], fullHeroClips), 'repouso_magic')

    // Fallback progressivo quando clipe específico não existe mas clipe de postura existe
    const stanceOnlyClips = ['repouso', 'atacar', 'atacar_sword_1h', 'atacar_crossbow', 'magia_magic']
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['adaga', 'adaga'], stanceOnlyClips),
      'atacar_sword_1h',
    )
    assert.equal(
      resolveWeaponClipName('ATTACKING', ['besta-de-mao'], stanceOnlyClips),
      'atacar_crossbow',
    )
    assert.equal(
      resolveWeaponClipName('CASTING', ['pergaminho-feitico'], stanceOnlyClips),
      'magia_magic',
    )

    // Fallback seguro para zumbis / GLBs legados sem clipes de armamento nem postura
    const zombieClips = ['repouso', 'andar', 'atacar', 'dano', 'morrer']
    assert.equal(resolveWeaponClipName('ATTACKING', ['adaga', 'adaga'], zombieClips), 'atacar')
    assert.equal(resolveWeaponClipName('ATTACKING', ['espada-longa'], zombieClips), 'atacar')
    assert.equal(resolveWeaponClipName('CASTING', ['pergaminho-feitico'], zombieClips), 'atacar')
    assert.equal(resolveWeaponClipName('IDLE', ['arco-longo'], zombieClips), 'repouso')
    assert.equal(resolveWeaponClipName('IDLE', ['espada'], []), null)
  })

  it('CharacterAnimationController prioriza clipe específico do armamento ativo via setEquippedItems', () => {
    const root = new THREE.Group()
    const clips = [
      makeClip('repouso'),
      makeClip('andar'),
      makeClip('correr'),
      makeClip('atacar'),
      makeClip('magia'),
      makeClip('repouso_heavy_2h'),
      makeClip('andar_heavy_2h'),
      makeClip('atacar_heavy_2h'),
      makeClip('atacar_great_sword'),
      makeClip('repouso_sword_1h'),
      makeClip('atacar_sword_1h'),
      makeClip('atacar_dual_dagger'),
      makeClip('repouso_magic'),
      makeClip('magia_magic'),
      makeClip('magia_scroll'),
    ]

    const ctrl = new CharacterAnimationController(root, clips, {
      defaultFadeSec: 0,
      initialEquippedItemIds: ['espada-longa'],
    })

    assert.equal(ctrl.getStance(), 'heavy_2h')
    assert.equal(ctrl.transitionTo('IDLE'), true)
    assert.equal(ctrl.getCurrentClipName(), 'repouso_heavy_2h')
    assert.equal(ctrl.transitionTo('WALKING'), true)
    assert.equal(ctrl.getCurrentClipName(), 'andar_heavy_2h')
    assert.equal(ctrl.transitionTo('ATTACKING'), true)
    assert.equal(ctrl.getCurrentClipName(), 'atacar_great_sword')

    // Troca para duas adagas
    ctrl.transitionTo('IDLE')
    assert.equal(ctrl.setEquippedItems(['adaga', 'adaga']), true)
    assert.equal(ctrl.getStance(), 'sword_1h')
    assert.equal(ctrl.getCurrentClipName(), 'repouso_sword_1h')
    assert.equal(ctrl.transitionTo('ATTACKING'), true)
    assert.equal(ctrl.getCurrentClipName(), 'atacar_dual_dagger')

    // Troca para pergaminho de feitiço
    ctrl.transitionTo('IDLE')
    assert.equal(ctrl.setEquippedItems(['pergaminho-feitico']), true)
    assert.equal(ctrl.getStance(), 'magic')
    assert.equal(ctrl.getCurrentClipName(), 'repouso_magic')
    assert.equal(ctrl.transitionTo('CASTING'), true)
    assert.equal(ctrl.getCurrentClipName(), 'magia_scroll')

    ctrl.dispose()
  })

  it('todos os 6 GLBs de animação dos heróis contêm os clipes base, de postura e dedicados por armamento', () => {
    const expectedStanceClips = EQUIPMENT_STANCES.flatMap((stance) => [
      `repouso_${stance}`,
      `andar_${stance}`,
      `correr_${stance}`,
      `atacar_${stance}`,
    ])

    for (const heroId of HERO_IDS) {
      const glbPath = path.join(ANIM_DIR, `${heroId}.glb`)
      assert.equal(fs.existsSync(glbPath), true, `Arquivo ausente: ${glbPath}`)

      const animations = readGlbAnimations(glbPath)
      const clipMap = new Map(animations.map((a) => [a.name.toLowerCase(), a]))

      for (const clipName of REQUIRED_BASE_CLIPS) {
        const clip = clipMap.get(clipName)
        assert.ok(clip, `${heroId}.glb deveria conter o clipe base "${clipName}"`)
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`)
        assert.ok(clip.samplers.length > 0, `${heroId}.glb clipe "${clipName}" sem samplers`)
      }

      for (const clipName of expectedStanceClips) {
        const clip = clipMap.get(clipName)
        assert.ok(clip, `${heroId}.glb deveria conter o clipe de postura "${clipName}"`)
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`)
      }

      for (const clipName of REQUIRED_WEAPON_CLIPS) {
        const clip = clipMap.get(clipName)
        assert.ok(clip, `${heroId}.glb deveria conter o clipe de armamento "${clipName}"`)
        assert.ok(clip.channels.length > 0, `${heroId}.glb clipe "${clipName}" sem channels`)
      }
    }
  })

  it('preserva os 12 GLBs de zumbis e necromante válidos e compatíveis com fallback seguro', () => {
    for (const enemyId of ZOMBIE_AND_NECRO_IDS) {
      const glbPath = path.join(ANIM_DIR, `${enemyId}.glb`)
      assert.equal(fs.existsSync(glbPath), true, `Arquivo de inimigo ausente: ${glbPath}`)
      const animations = readGlbAnimations(glbPath)
      const names = animations.map((a) => a.name.toLowerCase())
      assert.ok(names.includes('repouso'), `${enemyId}.glb deve manter "repouso"`)
      assert.ok(names.includes('andar'), `${enemyId}.glb deve manter "andar"`)
      assert.ok(names.includes('atacar'), `${enemyId}.glb deve manter "atacar"`)
      assert.ok(names.includes('morrer'), `${enemyId}.glb deve manter "morrer"`)
      assert.equal(resolveWeaponClipName('ATTACKING', ['espada-longa'], names), 'atacar')
      assert.equal(resolveWeaponClipName('IDLE', ['bow'], names), 'repouso')
    }
  })
})
