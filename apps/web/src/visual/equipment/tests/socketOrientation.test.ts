import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import * as THREE from "three";

import { attachEquipmentToSkeleton, clearAttachedEquipment } from "../attachEquipment.ts";
import {
  DEFAULT_EQUIPMENT_ATTACHMENTS,
  resolveEquipmentAttachment,
  resolveEquipmentLoadout,
  type EquipmentAttachmentStance,
} from "../attachmentConfig.ts";
import type { EquipmentAssetId } from "../../assets/assetManifest.ts";

const REPO_ROOT = fileURLToPath(new URL("../../../../../../", import.meta.url));
const HEROES = ["ann", "baldric", "clovis", "nelly", "samson", "silas"] as const;

type HeroId = (typeof HEROES)[number];

interface GlbJson {
  scene?: number;
  scenes?: Array<{ nodes?: number[] }>;
  nodes?: Array<{
    name?: string;
    children?: number[];
    matrix?: number[];
    translation?: number[];
    rotation?: number[];
    scale?: number[];
  }>;
  meshes?: Array<{
    name?: string;
    primitives?: Array<{ attributes?: { POSITION?: number } }>;
  }>;
  accessors?: Array<{
    bufferView: number;
    byteOffset?: number;
    componentType: number;
    count: number;
    type: "SCALAR" | "VEC2" | "VEC3" | "VEC4" | "MAT4";
    min?: number[];
    max?: number[];
  }>;
  bufferViews?: Array<{ byteOffset?: number; byteLength: number }>;
  animations?: Array<{
    name: string;
    channels: Array<{
      sampler: number;
      target: { node?: number; path: "translation" | "rotation" | "scale" | "weights" };
    }>;
    samplers: Array<{ input: number; output: number }>;
  }>;
}

const utf8Decoder = new TextDecoder("utf-8");

function isGlbJson(value: unknown): value is GlbJson {
  return typeof value === "object" && value !== null;
}

function isEquipmentAssetId(key: string): key is EquipmentAssetId {
  return Object.hasOwn(DEFAULT_EQUIPMENT_ATTACHMENTS, key);
}

function loadGlb(relativePath: string): { gltf: GlbJson; binBuf: Uint8Array | null } {
  const fullPath = path.join(REPO_ROOT, relativePath);
  const bytes = fs.readFileSync(fullPath);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jsonLen = view.getUint32(12, true);
  const parsed: unknown = JSON.parse(utf8Decoder.decode(bytes.subarray(20, 20 + jsonLen)));
  if (!isGlbJson(parsed)) {
    throw new Error(`GLB inválido: ${relativePath}`);
  }
  const gltf = parsed;
  const binChunkOffset = 20 + jsonLen;
  let binBuf: Uint8Array | null = null;
  if (binChunkOffset + 8 <= bytes.byteLength) {
    const binLen = view.getUint32(binChunkOffset, true);
    binBuf = bytes.subarray(binChunkOffset + 8, binChunkOffset + 8 + binLen);
  }
  return { gltf, binBuf };
}

function readFloatAccessor(gltf: GlbJson, binBuf: Uint8Array, accessorIdx: number): Float32Array {
  const acc = gltf.accessors![accessorIdx];
  const bv = gltf.bufferViews![acc.bufferView];
  const byteOffset = (bv.byteOffset ?? 0) + (acc.byteOffset ?? 0);
  const numComps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
  return new Float32Array(binBuf.buffer, binBuf.byteOffset + byteOffset, acc.count * numComps);
}

function buildSkeletonHierarchy(
  gltf: GlbJson,
  options: { animName?: string; binBuf?: Uint8Array | null } = {},
): THREE.Group {
  const nodes = (gltf.nodes ?? []).map((n, i) => {
    const obj = new THREE.Object3D();
    obj.name = n.name ?? `node_${i}`;
    if (n.matrix) {
      new THREE.Matrix4().fromArray(n.matrix).decompose(obj.position, obj.quaternion, obj.scale);
    } else {
      if (n.translation) obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      if (n.scale) obj.scale.fromArray(n.scale);
    }
    return obj;
  });

  (gltf.nodes ?? []).forEach((n, i) => {
    if (n.children) {
      for (const childIdx of n.children) {
        nodes[i].add(nodes[childIdx]);
      }
    }
  });

  if (
    options.animName !== undefined &&
    options.animName.length > 0 &&
    options.binBuf !== undefined &&
    options.binBuf !== null
  ) {
    const anim = (gltf.animations ?? []).find((a) => a.name === options.animName);
    assert.ok(anim, `Clipe ${options.animName} ausente no GLB de animação`);
    for (const ch of anim.channels) {
      if (ch.target.node === undefined) continue;
      const sampler = anim.samplers[ch.sampler];
      const vals = readFloatAccessor(gltf, options.binBuf, sampler.output);
      const targetNode = nodes[ch.target.node];
      if (ch.target.path === "rotation") {
        targetNode.quaternion.set(vals[0], vals[1], vals[2], vals[3]).normalize();
      } else if (ch.target.path === "translation") {
        targetNode.position.set(vals[0], vals[1], vals[2]);
      } else if (ch.target.path === "scale") {
        targetNode.scale.set(vals[0], vals[1], vals[2]);
      }
    }
  }

  const root = new THREE.Group();
  const sceneIdx = gltf.scene ?? 0;
  for (const nodeIdx of gltf.scenes?.[sceneIdx]?.nodes ?? []) {
    root.add(nodes[nodeIdx]);
  }
  root.updateMatrixWorld(true);
  return root;
}

const IGNORED_BODY_MESHES = new Set([
  "Base",
  "Espada",
  "Espada_2",
  "Cajado",
  "Arco",
  "Aljava",
  "Martelo",
]);

function measureHeroHeight(gltf: GlbJson): number {
  let minY = Infinity;
  let maxY = -Infinity;
  for (const mesh of gltf.meshes ?? []) {
    if (mesh.name !== undefined && IGNORED_BODY_MESHES.has(mesh.name)) continue;
    for (const prim of mesh.primitives ?? []) {
      const posIdx = prim.attributes?.POSITION;
      if (posIdx === undefined) continue;
      const acc = gltf.accessors?.[posIdx];
      if (acc?.min && acc?.max) {
        minY = Math.min(minY, acc.min[1]);
        maxY = Math.max(maxY, acc.max[1]);
      }
    }
  }
  return maxY - minY;
}

function getAttachedWorldVectors(
  root: THREE.Group,
  hero: HeroId,
  equipmentId: EquipmentAssetId,
  stance?: EquipmentAttachmentStance,
  slotIndex = 0,
): {
  readonly gripDistance: number;
  readonly worldScale: THREE.Vector3;
  readonly worldDir: (localAxis: readonly [number, number, number]) => THREE.Vector3;
} {
  clearAttachedEquipment(root);
  const cfg = resolveEquipmentAttachment(hero, equipmentId, slotIndex, stance);
  const equipmentNode = new THREE.Group();
  const attached = attachEquipmentToSkeleton(root, equipmentNode, equipmentId, cfg);
  assert.equal(attached, true, `Falha ao anexar ${equipmentId} em ${hero}`);

  root.updateMatrixWorld(true);
  const socketName =
    cfg.boneName === "RightHand"
      ? "RightHandSocket"
      : cfg.boneName === "LeftHand"
        ? "LeftHandSocket"
        : null;
  const bone =
    (socketName ? root.getObjectByName(socketName) : undefined) ??
    root.getObjectByName(cfg.boneName);
  assert.ok(bone, `Osso ${cfg.boneName} não encontrado em ${hero}`);

  const bonePos = new THREE.Vector3();
  const equipPos = new THREE.Vector3();
  const equipQuat = new THREE.Quaternion();
  const worldScale = new THREE.Vector3();
  bone.getWorldPosition(bonePos);
  equipmentNode.matrixWorld.decompose(equipPos, equipQuat, worldScale);

  return {
    gripDistance: bonePos.distanceTo(equipPos),
    worldScale,
    worldDir: (localAxis) =>
      new THREE.Vector3(localAxis[0], localAxis[1], localAxis[2]).applyQuaternion(equipQuat),
  };
}

describe("visual/equipment socket orientation & calibration (6 real hero GLBs)", () => {
  const restRigs = new Map<HeroId, { root: THREE.Group; height: number }>();
  const animGlbs = new Map<HeroId, { gltf: GlbJson; binBuf: Uint8Array | null }>();

  for (const hero of HEROES) {
    const { gltf } = loadGlb(`previews/herois/${hero}.glb`);
    restRigs.set(hero, {
      root: buildSkeletonHierarchy(gltf),
      height: measureHeroHeight(gltf),
    });
    animGlbs.set(hero, loadGlb(`previews/animacoes/${hero}.glb`));
  }

  it("orienta corretamente todas as famílias de armas nos 6 heróis em repouso (previews/herois/*.glb)", () => {
    for (const hero of HEROES) {
      const { root } = restRigs.get(hero)!;

      // Espadas / Adaga / Machado (1M): eixo longo (+Y) para frente (+Z) e cima (+Y)
      for (const id of ["espada", "espada-curta", "adaga", "machado"] as const) {
        const res = getAttachedWorldVectors(root, hero, id);
        const dir = res.worldDir([0, 1, 0]);
        assert.ok(
          dir.z > 0.55,
          `${hero}/${id} rest +Y deve apontar para frente (z=${dir.z.toFixed(3)})`,
        );
        assert.ok(
          dir.y > 0.45,
          `${hero}/${id} rest +Y deve apontar para cima (y=${dir.y.toFixed(3)})`,
        );
      }

      // Pesadas (2M): eixo longo (+Y) para frente e cima
      for (const id of ["espada-longa", "martelo", "machado-duplo"] as const) {
        const res = getAttachedWorldVectors(root, hero, id);
        const dir = res.worldDir([0, 1, 0]);
        assert.ok(
          dir.z > 0.55,
          `${hero}/${id} rest +Y deve apontar para frente (z=${dir.z.toFixed(3)})`,
        );
        assert.ok(
          dir.y > 0.55,
          `${hero}/${id} rest +Y deve apontar para cima (y=${dir.y.toFixed(3)})`,
        );
      }

      // Bestas (incluindo besta-orc): eixo de disparo (+Y) frontal (+Z) e topo/trilho (+Z) para cima (+Y)
      for (const id of ["besta", "besta-de-mao", "besta-de-repeticao", "besta-orc"] as const) {
        const res = getAttachedWorldVectors(root, hero, id);
        const shootDir = res.worldDir([0, 1, 0]);
        const topDir = res.worldDir([0, 0, 1]);
        assert.ok(
          shootDir.z > 0.92,
          `${hero}/${id} rest disparo (+Y) deve apontar para +Z (z=${shootDir.z.toFixed(3)})`,
        );
        assert.ok(
          Math.abs(shootDir.x) < 0.25,
          `${hero}/${id} rest disparo não deve apontar para o lado (x=${shootDir.x.toFixed(3)})`,
        );
        assert.ok(
          topDir.y > 0.9,
          `${hero}/${id} rest trilho (+Z) deve apontar para cima (y=${topDir.y.toFixed(3)})`,
        );
      }

      // Escudo: face frontal (+Z) voltada para frente/fora protegendo o tronco e topo (+Y) para cima
      {
        const res = getAttachedWorldVectors(root, hero, "escudo");
        const faceDir = res.worldDir([0, 0, 1]);
        const upDir = res.worldDir([0, 1, 0]);
        assert.ok(
          faceDir.z > 0.85,
          `${hero}/escudo rest face (+Z) deve apontar para frente (z=${faceDir.z.toFixed(3)})`,
        );
        assert.ok(
          faceDir.x > 0.1,
          `${hero}/escudo rest face (+Z) deve proteger lateral externa (x=${faceDir.x.toFixed(3)})`,
        );
        assert.ok(
          upDir.y > 0.9,
          `${hero}/escudo rest topo (+Y) deve ficar vertical (y=${upDir.y.toFixed(3)})`,
        );
      }

      // Arcos: lâminas (+Y) verticais e corda (-X) voltada para trás/peito (-Z)
      for (const id of ["arco-curto", "arco-longo"] as const) {
        const res = getAttachedWorldVectors(root, hero, id);
        const limbsDir = res.worldDir([0, 1, 0]);
        const stringDir = res.worldDir([-1, 0, 0]);
        assert.ok(
          limbsDir.y > 0.92,
          `${hero}/${id} rest lâminas (+Y) devem ficar verticais (y=${limbsDir.y.toFixed(3)})`,
        );
        assert.ok(
          stringDir.z < -0.9,
          `${hero}/${id} rest corda (-X) deve apontar para o peito (z=${stringDir.z.toFixed(3)})`,
        );
      }

      // Magia / Pergaminhos / Tocha / Bilis: eixo (+Y) erguido à frente do corpo
      for (const id of [
        "grimorio",
        "grimorio-azul",
        "pergaminho",
        "pergaminho-feitico",
        "pergaminho-encantamento",
        "tocha",
        "bilis-de-dragao",
      ] as const) {
        const res = getAttachedWorldVectors(root, hero, id);
        const dir = res.worldDir([0, 1, 0]);
        assert.ok(dir.y > 0.7, `${hero}/${id} rest +Y deve ficar erguido (y=${dir.y.toFixed(3)})`);
        assert.ok(
          dir.z > 0.45,
          `${hero}/${id} rest +Y deve ficar à frente (z=${dir.z.toFixed(3)})`,
        );
      }

      // Dual wield espelhado na LeftHand (ex.: segunda adaga)
      {
        const dual = resolveEquipmentLoadout(hero, ["adaga", "adaga"]);
        clearAttachedEquipment(root);
        const leftNode = new THREE.Group();
        attachEquipmentToSkeleton(root, leftNode, "adaga", dual[1].config);
        root.updateMatrixWorld(true);
        const q = new THREE.Quaternion();
        leftNode.getWorldQuaternion(q);
        const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
        assert.ok(
          dir.z > 0.55,
          `${hero}/adaga(LH) rest deve apontar para frente (z=${dir.z.toFixed(3)})`,
        );
        assert.ok(
          dir.y > 0.45,
          `${hero}/adaga(LH) rest deve apontar para cima (y=${dir.y.toFixed(3)})`,
        );
      }
    }
  });

  it("orienta corretamente todas as posturas animadas nos 6 heróis (previews/animacoes/*.glb)", () => {
    const stanceChecks: ReadonlyArray<{
      readonly anim: string;
      readonly stance: EquipmentAttachmentStance;
      readonly item: EquipmentAssetId;
      readonly axis: readonly [number, number, number];
      readonly check: (v: THREE.Vector3, hero: HeroId) => void;
    }> = [
      {
        anim: "repouso_sword_1h",
        stance: "sword_1h",
        item: "espada",
        axis: [0, 1, 0],
        check: (v, h) => {
          assert.ok(
            v.z > 0.55 && v.y > 0.55,
            `${h} repouso_sword_1h espada: ${v.toArray().join(", ")}`,
          );
        },
      },
      {
        anim: "repouso_heavy_2h",
        stance: "heavy_2h",
        item: "espada-longa",
        axis: [0, 1, 0],
        check: (v, h) => {
          assert.ok(
            v.z > 0.55 && v.y > 0.6,
            `${h} repouso_heavy_2h espada-longa: ${v.toArray().join(", ")}`,
          );
        },
      },
      {
        anim: "repouso_sword_shield",
        stance: "sword_shield",
        item: "escudo",
        axis: [0, 0, 1],
        check: (v, h) => {
          assert.ok(
            v.z > 0.9 && v.x > 0.05,
            `${h} repouso_sword_shield escudo: ${v.toArray().join(", ")}`,
          );
        },
      },
      {
        anim: "repouso_bow",
        stance: "bow",
        item: "arco-longo",
        axis: [0, 1, 0],
        check: (v, h) => {
          assert.ok(v.y > 0.95, `${h} repouso_bow arco-longo vertical: ${v.toArray().join(", ")}`);
        },
      },
      {
        anim: "repouso_crossbow",
        stance: "crossbow",
        item: "besta-orc",
        axis: [0, 1, 0],
        check: (v, h) => {
          assert.ok(
            v.z > 0.95 && Math.abs(v.x) < 0.15,
            `${h} repouso_crossbow besta-orc: ${v.toArray().join(", ")}`,
          );
        },
      },
      {
        anim: "repouso_magic",
        stance: "magic",
        item: "grimorio",
        axis: [0, 0, 1],
        check: (v, h) => {
          assert.ok(
            v.y > 0.65,
            `${h} repouso_magic grimorio capa (+Z) deve ficar voltada para cima: ${v.toArray().join(", ")}`,
          );
        },
      },
    ];

    for (const hero of HEROES) {
      const { gltf, binBuf } = animGlbs.get(hero)!;
      for (const sc of stanceChecks) {
        const posedRoot = buildSkeletonHierarchy(gltf, { animName: sc.anim, binBuf });
        const res = getAttachedWorldVectors(posedRoot, hero, sc.item, sc.stance);
        sc.check(res.worldDir(sc.axis), hero);
      }
    }
  });

  it("mantém a distância da empunhadura até RightHand/LeftHand <= 0.08m em todos os equipamentos visíveis nos 6 heróis", () => {
    const visibleHandItems = Object.keys(DEFAULT_EQUIPMENT_ATTACHMENTS).filter(
      (id): id is EquipmentAssetId => {
        if (!isEquipmentAssetId(id)) return false;
        const cfg = DEFAULT_EQUIPMENT_ATTACHMENTS[id];
        return (
          cfg.visibleWhenEquipped && (cfg.boneName === "RightHand" || cfg.boneName === "LeftHand")
        );
      },
    );
    assert.ok(visibleHandItems.length >= 18);

    for (const hero of HEROES) {
      const { root } = restRigs.get(hero)!;
      for (const item of visibleHandItems) {
        const res = getAttachedWorldVectors(root, hero, item);
        assert.ok(
          res.gripDistance <= 0.08,
          `${hero}/${item} distância da empunhadura ${res.gripDistance.toFixed(4)}m excede 0.08m`,
        );
      }
    }
  });

  it("mantém escala mundial efetiva de espada-longa, besta-orc e escudo proporcional à altura de cada herói", () => {
    const trackedItems = ["espada-longa", "besta-orc", "escudo"] as const;
    const samsonHeight = restRigs.get("samson")!.height;
    const silasHeight = restRigs.get("silas")!.height;
    assert.ok(
      samsonHeight > 1.3 && samsonHeight < 1.45,
      `altura esperada do Samson ~1.37m, obtido ${samsonHeight}`,
    );
    assert.ok(silasHeight > 1.85, `altura esperada do Silas ~1.92m, obtido ${silasHeight}`);

    for (const item of trackedItems) {
      const scalesByHero = new Map<HeroId, number>();
      for (const hero of HEROES) {
        const { root, height } = restRigs.get(hero)!;
        const res = getAttachedWorldVectors(root, hero, item);
        // Escala deve ser uniforme nos 3 eixos
        assert.ok(Math.abs(res.worldScale.x - res.worldScale.y) < 1e-4);
        assert.ok(Math.abs(res.worldScale.y - res.worldScale.z) < 1e-4);

        const scalePerMeter = res.worldScale.x / height;
        assert.ok(
          scalePerMeter >= 0.48 && scalePerMeter <= 0.62,
          `${hero}/${item} razão escala/altura fora da faixa proporcional: ${scalePerMeter.toFixed(3)}`,
        );
        scalesByHero.set(hero, res.worldScale.x);
      }

      assert.ok(
        scalesByHero.get("samson")! < scalesByHero.get("ann")!,
        `${item}: Samson deve ter escala menor que Ann`,
      );
      assert.ok(
        scalesByHero.get("ann")! < scalesByHero.get("baldric")!,
        `${item}: Ann deve ter escala menor que Baldric`,
      );
      assert.ok(
        scalesByHero.get("clovis")! < scalesByHero.get("silas")!,
        `${item}: Clovis deve ter escala menor que Silas`,
      );
    }
  });
});
