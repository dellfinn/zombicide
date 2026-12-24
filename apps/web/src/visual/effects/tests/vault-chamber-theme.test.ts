import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";

import {
  applyVaultChamberMaterials,
  computeVaultChamberScale,
  disposeVaultChamberMaterials,
  VAULT_CHAMBER_BASE_SIZE,
  VAULT_CHAMBER_MODEL_PATH,
  VAULT_CHAMBER_THEMES,
} from "../vaultChamberTheme.ts";

function buildMockChamberScene(sharedMaterials: {
  readonly lantern: THREE.MeshStandardMaterial;
  readonly trim: THREE.MeshStandardMaterial;
  readonly stone: THREE.MeshStandardMaterial;
}): THREE.Group {
  const group = new THREE.Group();
  const geom = new THREE.BoxGeometry(1, 1, 1);
  const lanternMesh = new THREE.Mesh(geom, sharedMaterials.lantern);
  const trimMesh = new THREE.Mesh(geom, sharedMaterials.trim);
  const stoneMesh = new THREE.Mesh(geom, sharedMaterials.stone);
  group.add(lanternMesh, trimMesh, stoneMesh);
  return group;
}

describe("visual/effects/vaultChamberTheme", () => {
  it("aplica temas amarelo e violeta em instâncias independentes a partir de um único GLB sem mutar materiais compartilhados", () => {
    const shared = {
      lantern: new THREE.MeshStandardMaterial({ name: "Mat_Vault_LanternGlass", color: "#ffffff" }),
      trim: new THREE.MeshStandardMaterial({ name: "Mat_Vault_AccentTrim", color: "#888888" }),
      stone: new THREE.MeshStandardMaterial({ name: "Mat_Vault_StoneMid", color: "#554c41" }),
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

    const yellowLantern = (yellowRoot.children[0] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    const violetLantern = (violetRoot.children[0] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    const yellowTrim = (yellowRoot.children[1] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;
    const violetTrim = (violetRoot.children[1] as THREE.Mesh)
      .material as THREE.MeshStandardMaterial;

    assert.notEqual(yellowLantern, shared.lantern, "Deve clonar material da lanterna por instância");
    assert.notEqual(violetLantern, shared.lantern, "Deve clonar material da lanterna por instância");
    assert.notEqual(yellowLantern, violetLantern, "Instâncias amarela e violeta devem ser isoladas");

    assert.equal(
      `#${yellowLantern.emissive.getHexString()}`,
      VAULT_CHAMBER_THEMES.yellow.lanternEmissive,
    );
    assert.equal(
      `#${violetLantern.emissive.getHexString()}`,
      VAULT_CHAMBER_THEMES.violet.lanternEmissive,
    );
    assert.equal(`#${yellowTrim.color.getHexString()}`, VAULT_CHAMBER_THEMES.yellow.trimColor);
    assert.equal(`#${violetTrim.color.getHexString()}`, VAULT_CHAMBER_THEMES.violet.trimColor);
    assert.ok(
      violetLantern.emissiveIntensity > yellowLantern.emissiveIntensity,
      "Cripta ocupada pelo herói ativo deve brilhar mais forte que cripta apenas acessível",
    );

    // Re-aplicar tema não deve clonar novamente (evita vazamento de materiais em re-render)
    applyVaultChamberMaterials(yellowRoot, {
      color: "yellow",
      isAccessible: false,
      isOccupiedByActiveHero: false,
    });
    assert.equal(
      (yellowRoot.children[0] as THREE.Mesh).material,
      yellowLantern,
      "Reaplicação de estado deve reutilizar o material clonado da instância",
    );

    disposeVaultChamberMaterials(yellowRoot);
    disposeVaultChamberMaterials(violetRoot);
    shared.lantern.dispose();
    shared.trim.dispose();
    shared.stone.dispose();
  });

  it("calcula escala proporcional aos bounds da zona da cripta e usa o modelo único compartilhado", () => {
    assert.equal(VAULT_CHAMBER_MODEL_PATH, "pecas/camara-cripta.glb");
    assert.equal(computeVaultChamberScale(VAULT_CHAMBER_BASE_SIZE), 1);
    assert.equal(computeVaultChamberScale(6.2), 2);
    assert.equal(computeVaultChamberScale(0), 1);
  });
});
