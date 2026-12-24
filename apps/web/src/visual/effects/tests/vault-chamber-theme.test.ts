import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import { MeshStandardNodeMaterial } from "three/webgpu";

import {
  applyVaultChamberMaterials,
  computeVaultChamberExclusionZone,
  computeVaultChamberScale,
  disposeVaultChamberMaterials,
  VAULT_CHAMBER_BASE_SIZE,
  VAULT_CHAMBER_HATCH_EXTENT_X,
  VAULT_CHAMBER_MODEL_PATH,
  VAULT_CHAMBER_THEMES,
} from "../vaultChamberTheme.ts";

function buildMockChamberScene(sharedMaterials: {
  readonly lantern: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly stone: THREE.MeshStandardMaterial;
  readonly wood: THREE.MeshStandardMaterial;
  readonly iron: THREE.MeshStandardMaterial;
}): THREE.Group {
  const group = new THREE.Group();
  const geom = new THREE.BoxGeometry(1, 1, 1);
  group.add(
    new THREE.Mesh(geom, sharedMaterials.lantern),
    new THREE.Mesh(geom, sharedMaterials.trim),
    new THREE.Mesh(geom, sharedMaterials.stone),
    new THREE.Mesh(geom, sharedMaterials.wood),
    new THREE.Mesh(geom, sharedMaterials.iron),
  );
  return group;
}

function getVaultNodeMaterial(obj: THREE.Object3D): MeshStandardNodeMaterial {
  assert.ok(obj instanceof THREE.Mesh, "Esperado THREE.Mesh");
  assert.ok(
    obj.material instanceof MeshStandardNodeMaterial,
    "Esperado MeshStandardNodeMaterial após applyVaultChamberMaterials",
  );
  return obj.material;
}

describe("visual/effects/vaultChamberTheme", () => {
  it("aplica texturas PBR (albedo, normalMap, roughnessMap) e iluminação TSL isolada entre cripta amarela e violeta", () => {
    const shared = {
      lantern: new THREE.MeshStandardMaterial({ name: "Mat_Vault_LanternGlass", color: "#ffffff" }),
      trim: new THREE.MeshStandardMaterial({ name: "Mat_Vault_AccentTrim", color: "#888888" }),
      stone: new THREE.MeshStandardMaterial({ name: "Mat_Vault_StoneMid", color: "#554c41" }),
      wood: new THREE.MeshStandardMaterial({ name: "Mat_Vault_WoodWarm", color: "#5e3e26" }),
      iron: new THREE.MeshStandardMaterial({ name: "Mat_Vault_IronForged", color: "#4e5560" }),
    };

    const yellowRoot = buildMockChamberScene(shared);
    const violetRoot = buildMockChamberScene(shared);

    applyVaultChamberMaterials(yellowRoot, {
      color: "yellow",
      isAccessible: true,
      isOccupiedByActiveHero: false,
    });
    applyVaultChamberMaterials(violetRoot, {
      color: "violet",
      isAccessible: true,
      isOccupiedByActiveHero: true,
    });

    const yellowLantern = getVaultNodeMaterial(yellowRoot.children[0]);
    const violetLantern = getVaultNodeMaterial(violetRoot.children[0]);
    const yellowStone = getVaultNodeMaterial(yellowRoot.children[2]);
    const yellowWood = getVaultNodeMaterial(yellowRoot.children[3]);
    const yellowIron = getVaultNodeMaterial(yellowRoot.children[4]);

    assert.notEqual(
      yellowLantern,
      shared.lantern,
      "Deve isolar material da lanterna por instância",
    );
    assert.notEqual(
      violetLantern,
      shared.lantern,
      "Deve isolar material da lanterna por instância",
    );
    assert.notEqual(
      yellowLantern,
      violetLantern,
      "Instâncias amarela e violeta devem ser isoladas",
    );

    assert.equal(
      `#${yellowLantern.emissive.getHexString()}`,
      VAULT_CHAMBER_THEMES.yellow.lanternEmissive,
    );
    assert.equal(
      `#${violetLantern.emissive.getHexString()}`,
      VAULT_CHAMBER_THEMES.violet.lanternEmissive,
    );
    assert.ok(
      violetLantern.emissiveIntensity > yellowLantern.emissiveIntensity,
      "Cripta ocupada pelo herói ativo deve brilhar mais forte que cripta apenas acessível",
    );

    // Todos os materiais estruturais devem ter mapas PBR reais (map, normalMap, roughnessMap)
    for (const [label, mat] of [
      ["stone", yellowStone],
      ["wood", yellowWood],
      ["iron", yellowIron],
    ] as const) {
      assert.ok(mat.map instanceof THREE.DataTexture, `${label} deve receber albedo PBR`);
      assert.ok(mat.normalMap instanceof THREE.DataTexture, `${label} deve receber normalMap PBR`);
      assert.ok(
        mat.roughnessMap instanceof THREE.DataTexture,
        `${label} deve receber roughnessMap PBR`,
      );
    }

    // Ferro forjado deve manter roughness fosca e normalScale suave (sem aliasing especular)
    assert.ok(yellowIron.roughness >= 0.55, "Ferro forjado deve evitar roughness espelhada");
    assert.ok(
      yellowIron.normalScale.x <= 0.3,
      "Ferro forjado deve manter normalScale suave para evitar chuvisco especular",
    );

    // Re-aplicar tema reutiliza o material da instância (zero vazamento em re-render)
    applyVaultChamberMaterials(yellowRoot, {
      color: "yellow",
      isAccessible: false,
      isOccupiedByActiveHero: false,
    });
    assert.equal(
      getVaultNodeMaterial(yellowRoot.children[0]),
      yellowLantern,
      "Reaplicação de estado deve reutilizar o material clonado da instância",
    );

    disposeVaultChamberMaterials(yellowRoot);
    disposeVaultChamberMaterials(violetRoot);
    shared.lantern.dispose();
    shared.trim.dispose();
    shared.stone.dispose();
    shared.wood.dispose();
    shared.iron.dispose();
  });

  it("calcula escala proporcional e zona de exclusão cobrindo o footprint real dos alçapões abertos", () => {
    assert.equal(VAULT_CHAMBER_MODEL_PATH, "pecas/camara-cripta.glb");
    assert.equal(computeVaultChamberScale(VAULT_CHAMBER_BASE_SIZE), 1);
    assert.equal(computeVaultChamberScale(6.2), 2);
    assert.equal(computeVaultChamberScale(0), 1);

    const exclusion = computeVaultChamberExclusionZone("yellow", {
      center: [8.8, 0, -2.175],
      width: 3.1,
      depth: 3.1,
    });
    assert.equal(exclusion.id, "vault:yellow");
    assert.ok(
      exclusion.maxX - exclusion.minX >= 3.1 + VAULT_CHAMBER_HATCH_EXTENT_X * 2 - 0.01,
      "Zona de exclusão deve cobrir os dois alçapões abertos em -X/+X",
    );
    assert.ok(
      exclusion.maxZ - exclusion.minZ > 3.1,
      "Zona de exclusão deve incluir margem lateral em Z",
    );
  });
});
