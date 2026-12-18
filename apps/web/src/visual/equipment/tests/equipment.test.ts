import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as THREE from 'three'

import {
  attachEquipmentToSkeleton,
  attachNecromancerSignatureProps,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
} from '../attachEquipment.ts'
import { resolveEquipmentAttachment } from '../attachmentConfig.ts'

describe('visual/equipment skeleton attachment', () => {
  it('oculta objetos de apresentação soltos e Base duplicada, e anexa armas em RightHand e LeftHand', () => {
    const root = new THREE.Group()
    const looseSword = new THREE.Mesh()
    looseSword.name = 'Espada'
    const baseNode = new THREE.Mesh()
    baseNode.name = 'Base'
    const rightHand = new THREE.Bone()
    rightHand.name = 'RightHand'
    const leftHand = new THREE.Bone()
    leftHand.name = 'LeftHand'
    root.add(looseSword, baseNode, rightHand, leftHand)

    const hidden = prepareCharacterGltfHierarchy(root, {
      presentationNodes: ['Espada'],
      hideBaseNode: true,
      baseNodeName: 'Base',
    })
    assert.deepEqual(hidden, ['Espada', 'Base'])
    assert.equal(looseSword.visible, false)
    assert.equal(baseNode.visible, false)

    const swordCfg = resolveEquipmentAttachment('clovis', 'espada-curta', 0)
    const shieldCfg = resolveEquipmentAttachment('clovis', 'escudo', 1)
    assert.equal(swordCfg.boneName, 'RightHand')
    assert.equal(shieldCfg.boneName, 'LeftHand')

    assert.equal(
      attachEquipmentToSkeleton(root, new THREE.Group(), 'espada-curta', swordCfg),
      true,
    )
    assert.equal(
      attachEquipmentToSkeleton(root, new THREE.Group(), 'escudo', shieldCfg),
      true,
    )
    assert.equal(rightHand.children.length, 1)
    assert.equal(leftHand.children.length, 1)

    // Armadura rígida não deve ser vestida no corpo para evitar clipping
    const plateCfg = resolveEquipmentAttachment('clovis', 'armadura-de-placas', 0)
    assert.equal(plateCfg.visibleWhenEquipped, false)
    assert.equal(
      attachEquipmentToSkeleton(root, new THREE.Group(), 'armadura-de-placas', plateCfg),
      false,
    )

    clearAttachedEquipment(root)
    assert.equal(rightHand.children.length, 0)
    assert.equal(leftHand.children.length, 0)
  })

  it('encaixa Cajado em RightHand e Caveira em LeftHand no Necromante', () => {
    const root = new THREE.Group()
    const staff = new THREE.Group()
    staff.name = 'Cajado'
    staff.visible = false
    const skull = new THREE.Group()
    skull.name = 'Caveira'
    skull.visible = false
    const rightHand = new THREE.Bone()
    rightHand.name = 'RightHand'
    const leftHand = new THREE.Bone()
    leftHand.name = 'LeftHand'
    root.add(staff, skull, rightHand, leftHand)

    const result = attachNecromancerSignatureProps(root)
    assert.equal(result.staffAttached, true)
    assert.equal(result.skullAttached, true)
    assert.equal(staff.parent, rightHand)
    assert.equal(skull.parent, leftHand)
    assert.equal(staff.visible, true)
    assert.equal(skull.visible, true)
  })
})
