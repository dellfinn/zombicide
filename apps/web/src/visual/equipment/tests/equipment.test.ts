import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";

import {
  attachEquipmentToSkeleton,
  attachNecromancerSignatureProps,
  clearAttachedEquipment,
  prepareCharacterGltfHierarchy,
} from "../attachEquipment.ts";
import {
  CHARACTER_SCALE_OVERRIDES,
  DEFAULT_EQUIPMENT_ATTACHMENTS,
  LEFT_HAND_MIRROR,
  STANCE_ATTACHMENT_OVERRIDES,
  resolveEquipmentAttachment,
  resolveEquipmentLoadout,
} from "../attachmentConfig.ts";
import { EQUIPMENT_MANIFEST, type EquipmentAssetId } from "../../assets/assetManifest.ts";
import { getEquipmentAsset } from "../../assets/assetRegistry.ts";

const norm = (v: number) => (v === 0 ? 0 : v);

describe("visual/equipment skeleton attachment", () => {
  it("oculta objetos de apresentação soltos e Base duplicada, e anexa armas em RightHand e LeftHand", () => {
    const root = new THREE.Group();
    const looseSword = new THREE.Mesh();
    looseSword.name = "Espada";
    const baseNode = new THREE.Mesh();
    baseNode.name = "Base";
    const rightHand = new THREE.Bone();
    rightHand.name = "RightHand";
    const leftHand = new THREE.Bone();
    leftHand.name = "LeftHand";
    root.add(looseSword, baseNode, rightHand, leftHand);

    const hidden = prepareCharacterGltfHierarchy(root, {
      presentationNodes: ["Espada"],
      hideBaseNode: true,
      baseNodeName: "Base",
    });
    assert.deepEqual(hidden, ["Espada", "Base"]);
    assert.equal(looseSword.visible, false);
    assert.equal(baseNode.visible, false);

    const swordCfg = resolveEquipmentAttachment("clovis", "espada-curta", 0);
    const shieldCfg = resolveEquipmentAttachment("clovis", "escudo", 1);
    assert.equal(swordCfg.boneName, "RightHand");
    assert.equal(shieldCfg.boneName, "LeftHand");

    assert.equal(
      attachEquipmentToSkeleton(root, new THREE.Group(), "espada-curta", swordCfg),
      true,
    );
    assert.equal(attachEquipmentToSkeleton(root, new THREE.Group(), "escudo", shieldCfg), true);
    assert.equal(rightHand.children.length, 1);
    assert.equal(leftHand.children.length, 1);

    // Armadura rígida não deve ser vestida no corpo para evitar clipping
    const plateCfg = resolveEquipmentAttachment("clovis", "armadura-de-placas", 0);
    assert.equal(plateCfg.visibleWhenEquipped, false);
    assert.equal(
      attachEquipmentToSkeleton(root, new THREE.Group(), "armadura-de-placas", plateCfg),
      false,
    );

    clearAttachedEquipment(root);
    assert.equal(rightHand.children.length, 0);
    assert.equal(leftHand.children.length, 0);
  });

  it("normaliza escala e posição do holder quando o osso pai possui escala não unitária sem cancelar escala externa da miniatura", () => {
    const tabletopMiniatureWrapper = new THREE.Group();
    tabletopMiniatureWrapper.scale.setScalar(0.5);

    const characterRoot = new THREE.Group();
    const armature = new THREE.Group();
    armature.name = "Armature";
    armature.scale.setScalar(0.01); // típico de exportações FBX/Mixamo em cm
    const rightHand = new THREE.Bone();
    rightHand.name = "RightHand";
    rightHand.scale.set(2, 1.5, 0.5); // escala não uniforme adicional no osso

    armature.add(rightHand);
    characterRoot.add(armature);
    tabletopMiniatureWrapper.add(characterRoot);

    const cfg = resolveEquipmentAttachment("samson", "besta-orc", 0, "crossbow");
    const equipMesh = new THREE.Group();
    const attached = attachEquipmentToSkeleton(characterRoot, equipMesh, "besta-orc", cfg);
    assert.equal(attached, true);

    tabletopMiniatureWrapper.updateMatrixWorld(true);
    const worldScale = new THREE.Vector3();
    equipMesh.getWorldScale(worldScale);

    // Escala mundial esperada: cfg.scale (0.78) * tabletopMiniatureWrapper (0.5) = 0.39 uniforme
    const expectedWorldScale = cfg.scale * 0.5;
    assert.ok(Math.abs(worldScale.x - expectedWorldScale) < 1e-4, `worldScale.x=${worldScale.x}`);
    assert.ok(Math.abs(worldScale.y - expectedWorldScale) < 1e-4, `worldScale.y=${worldScale.y}`);
    assert.ok(Math.abs(worldScale.z - expectedWorldScale) < 1e-4, `worldScale.z=${worldScale.z}`);

    // Distância do ponto de empunhadura até a origem do osso em coordenadas do personagem preservada
    const boneWorldPos = new THREE.Vector3();
    const equipWorldPos = new THREE.Vector3();
    rightHand.getWorldPosition(boneWorldPos);
    equipMesh.getWorldPosition(equipWorldPos);
    const distInCharacterSpace = boneWorldPos.distanceTo(equipWorldPos) / 0.5;
    const expectedOffsetNorm = Math.hypot(
      cfg.positionOffset[0],
      cfg.positionOffset[1],
      cfg.positionOffset[2],
    );
    assert.ok(
      Math.abs(distInCharacterSpace - expectedOffsetNorm) < 1e-4,
      `dist=${distInCharacterSpace}, expected=${expectedOffsetNorm}`,
    );
  });

  it("encaixa Cajado em RightHand e Caveira em LeftHand no Necromante", () => {
    const root = new THREE.Group();
    const staff = new THREE.Group();
    staff.name = "Cajado";
    staff.visible = false;
    const skull = new THREE.Group();
    skull.name = "Caveira";
    skull.visible = false;
    const rightHand = new THREE.Bone();
    rightHand.name = "RightHand";
    const leftHand = new THREE.Bone();
    leftHand.name = "LeftHand";
    root.add(staff, skull, rightHand, leftHand);

    const result = attachNecromancerSignatureProps(root);
    assert.equal(result.staffAttached, true);
    assert.equal(result.skullAttached, true);
    assert.equal(staff.parent, rightHand);
    assert.equal(skull.parent, leftHand);
    assert.equal(staff.visible, true);
    assert.equal(skull.visible, true);
  });

  it('aloca mãos distintas para ["escudo", "espada"] e ["espada", "escudo"] sem sobreposição', () => {
    const shieldFirst = resolveEquipmentLoadout("clovis", ["escudo", "espada"], "sword_shield");
    assert.equal(shieldFirst.length, 2);
    assert.equal(shieldFirst[0].equipmentId, "escudo");
    assert.equal(shieldFirst[0].slotIndex, 0);
    assert.equal(shieldFirst[0].config.boneName, "LeftHand");
    assert.equal(shieldFirst[1].equipmentId, "espada");
    assert.equal(shieldFirst[1].slotIndex, 1);
    assert.equal(shieldFirst[1].config.boneName, "RightHand");

    const swordFirst = resolveEquipmentLoadout("clovis", ["espada", "escudo"], "sword_shield");
    assert.equal(swordFirst.length, 2);
    assert.equal(swordFirst[0].equipmentId, "espada");
    assert.equal(swordFirst[0].config.boneName, "RightHand");
    assert.equal(swordFirst[1].equipmentId, "escudo");
    assert.equal(swordFirst[1].config.boneName, "LeftHand");
  });

  it('aloca ["adaga", "adaga"] em RightHand e LeftHand com espelhamento consistente', () => {
    const dual = resolveEquipmentLoadout("ann", ["adaga", "adaga"], "sword_1h");
    assert.equal(dual.length, 2);
    const [right, left] = dual;

    assert.equal(right.config.boneName, "RightHand");
    assert.equal(left.config.boneName, "LeftHand");
    assert.equal(
      left.config.positionOffset[0],
      norm(right.config.positionOffset[0] * LEFT_HAND_MIRROR.positionSign[0]),
    );
    assert.equal(
      left.config.rotationOffset[1],
      norm(right.config.rotationOffset[1] * LEFT_HAND_MIRROR.rotationSign[1]),
    );
    assert.equal(
      left.config.rotationOffset[2],
      norm(right.config.rotationOffset[2] * LEFT_HAND_MIRROR.rotationSign[2]),
    );
    assert.notEqual(right.config.positionOffset[0], left.config.positionOffset[0]);
    assert.notEqual(right.config.rotationOffset[1], left.config.rotationOffset[1]);
  });

  it("orienta arco-curto na LeftHand com rotação calibrada para postura bow", () => {
    const loadout = resolveEquipmentLoadout("silas", ["arco-curto"], "bow");
    assert.equal(loadout.length, 1);
    assert.equal(loadout[0].config.boneName, "LeftHand");
    assert.deepEqual(
      loadout[0].config.rotationOffset,
      STANCE_ATTACHMENT_OVERRIDES.bow?.["arco-curto"]?.rotationOffset,
    );
  });

  it("permite que todos os 6 heróis equipem qualquer arma com escala proporcional uniforme", () => {
    const heroes = ["ann", "baldric", "clovis", "nelly", "samson", "silas"] as const;
    const weapons: readonly EquipmentAssetId[] = [
      "arco-curto",
      "espada",
      "escudo",
      "grimorio",
      "martelo",
      "adaga",
      "besta-orc",
    ];

    for (const hero of heroes) {
      const heroScale = CHARACTER_SCALE_OVERRIDES[hero];
      assert.ok(heroScale > 0, `escala ausente para ${hero}`);
      for (const weapon of weapons) {
        const expectedScale = DEFAULT_EQUIPMENT_ATTACHMENTS[weapon].scale * heroScale;
        const cfg = resolveEquipmentAttachment(hero, weapon, 0);
        assert.equal(cfg.visibleWhenEquipped, true, `${hero} deve exibir ${weapon}`);
        assert.equal(cfg.scale, expectedScale, `${hero} deve escalar ${weapon} uniformemente`);
      }
    }

    assert.ok(
      CHARACTER_SCALE_OVERRIDES.samson >= 0.74 && CHARACTER_SCALE_OVERRIDES.samson <= 0.82,
      `samson (1.37m) deve ter escala proporcional reduzida, recebido ${CHARACTER_SCALE_OVERRIDES.samson}`,
    );
    assert.ok(CHARACTER_SCALE_OVERRIDES.samson < CHARACTER_SCALE_OVERRIDES.ann);
    assert.equal(CHARACTER_SCALE_OVERRIDES.silas, 1.02);
  });

  it("trocas sequenciais de equipamento não deixam resíduos nem removem ossos", () => {
    const root = new THREE.Group();
    const rightHand = new THREE.Bone();
    rightHand.name = "RightHand";
    const leftHand = new THREE.Bone();
    leftHand.name = "LeftHand";
    const spine = new THREE.Bone();
    spine.name = "Spine";
    root.add(rightHand, leftHand, spine);

    const loadouts: ReadonlyArray<readonly EquipmentAssetId[]> = [
      ["escudo", "espada"],
      ["adaga", "adaga"],
      ["arco-curto"],
      ["martelo"],
      ["grimorio", "espada-curta"],
    ];

    for (const items of loadouts) {
      clearAttachedEquipment(root);
      assert.equal(rightHand.children.length, 0);
      assert.equal(leftHand.children.length, 0);
      assert.equal(spine.children.length, 0);

      const resolved = resolveEquipmentLoadout("clovis", items);
      for (const slot of resolved) {
        attachEquipmentToSkeleton(root, new THREE.Mesh(), slot.equipmentId, slot.config);
      }
    }

    clearAttachedEquipment(root);
    assert.equal(rightHand.children.length, 0);
    assert.equal(leftHand.children.length, 0);
    assert.equal(spine.children.length, 0);
    assert.equal(root.children.length, 3);
  });

  it("registra espada-longa, pergaminho-feitico e pergaminho-encantamento no manifesto, registry e sockets", () => {
    // Manifesto
    assert.equal(EQUIPMENT_MANIFEST["espada-longa"].path, "equipamentos/espada-longa.glb");
    assert.equal(
      EQUIPMENT_MANIFEST["pergaminho-feitico"].path,
      "equipamentos/pergaminho-feitico.glb",
    );
    assert.equal(
      EQUIPMENT_MANIFEST["pergaminho-encantamento"].path,
      "equipamentos/pergaminho-encantamento.glb",
    );

    // Registry: mapeamentos novos e aliases legados
    assert.equal(getEquipmentAsset("great_sword")?.id, "espada-longa");
    assert.equal(getEquipmentAsset("great-sword")?.id, "espada-longa");
    assert.equal(getEquipmentAsset("espada-longa")?.id, "espada-longa");

    for (const spellId of [
      "fireball",
      "fire_bolt",
      "fire-bolt",
      "death_strike",
      "death-strike",
      "inferno",
      "lightning_bolt",
      "lightning-bolt",
      "mana_blast",
      "mana-blast",
      "pergaminho-feitico",
    ]) {
      assert.equal(
        getEquipmentAsset(spellId)?.id,
        "pergaminho-feitico",
        `${spellId} deve mapear para pergaminho-feitico`,
      );
    }
    assert.equal(getEquipmentAsset("grimorio")?.id, "grimorio");
    assert.equal(getEquipmentAsset("grimorio-azul")?.id, "grimorio-azul");

    for (const enchantId of [
      "healing",
      "invisibility",
      "repulse",
      "speed",
      "pergaminho-encantamento",
    ]) {
      assert.equal(
        getEquipmentAsset(enchantId)?.id,
        "pergaminho-encantamento",
        `${enchantId} deve mapear para pergaminho-encantamento`,
      );
    }
    assert.equal(getEquipmentAsset("pergaminho")?.id, "pergaminho");
    assert.equal(getEquipmentAsset("scroll")?.id, "pergaminho");

    // Sockets e overrides de postura
    const greatSwordBase = DEFAULT_EQUIPMENT_ATTACHMENTS["espada-longa"];
    assert.equal(greatSwordBase.boneName, "RightHand");
    assert.equal(greatSwordBase.handedness, "right");
    assert.ok(STANCE_ATTACHMENT_OVERRIDES.heavy_2h?.["espada-longa"]);

    const greatSwordHeavy = resolveEquipmentAttachment("clovis", "espada-longa", 0, "heavy_2h");
    assert.equal(greatSwordHeavy.boneName, "RightHand");
    assert.deepEqual(
      greatSwordHeavy.rotationOffset,
      STANCE_ATTACHMENT_OVERRIDES.heavy_2h?.["espada-longa"]?.rotationOffset,
    );

    const spellScrollBase = DEFAULT_EQUIPMENT_ATTACHMENTS["pergaminho-feitico"];
    const enchantScrollBase = DEFAULT_EQUIPMENT_ATTACHMENTS["pergaminho-encantamento"];
    assert.equal(spellScrollBase.boneName, "LeftHand");
    assert.equal(spellScrollBase.handedness, "either");
    assert.equal(enchantScrollBase.boneName, "LeftHand");
    assert.equal(enchantScrollBase.handedness, "either");
    assert.ok(STANCE_ATTACHMENT_OVERRIDES.magic?.["pergaminho-feitico"]);
    assert.ok(STANCE_ATTACHMENT_OVERRIDES.magic?.["pergaminho-encantamento"]);

    // Loadout sem sobreposição de mãos
    const swordAndSpell = resolveEquipmentLoadout(
      "baldric",
      ["espada-longa", "pergaminho-feitico"],
      "magic",
    );
    assert.equal(swordAndSpell[0].config.boneName, "RightHand");
    assert.equal(swordAndSpell[1].config.boneName, "LeftHand");

    const dualScrolls = resolveEquipmentLoadout(
      "baldric",
      ["pergaminho-feitico", "pergaminho-encantamento"],
      "magic",
    );
    assert.equal(dualScrolls[0].config.boneName, "LeftHand");
    assert.equal(dualScrolls[1].config.boneName, "RightHand");

    const shieldAndSpell = resolveEquipmentLoadout(
      "baldric",
      ["escudo", "pergaminho-feitico"],
      "magic",
    );
    assert.equal(shieldAndSpell[0].config.boneName, "LeftHand");
    assert.equal(shieldAndSpell[1].config.boneName, "RightHand");
  });
});
