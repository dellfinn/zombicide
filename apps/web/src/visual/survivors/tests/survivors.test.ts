import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import type { CharacterSheetViewCompatible, SurvivorVisualState } from "../types";

import {
  adaptCharacterSheetToVisualState,
  computeAnimationSample,
  deriveShortTag,
  isValidModelUrl,
  resolveFacingRadians,
  resolveSurvivorVisualFlags,
} from "../visualState.ts";

describe("resolveSurvivorVisualFlags, animações e fallback GLB/GLTF", () => {
  const baseState: SurvivorVisualState = {
    entityId: "surv-clovis",
    name: "Clovis Ironhand",
    controllerId: "player-1",
    zoneId: "tile-2:z0",
    playerColor: "#d4a65a",
    health: 3,
    maxHealth: 3,
    actionsRemaining: 3,
    maxActions: 3,
    dangerLevel: "blue",
    isActiveTurn: false,
    isSelected: false,
    facing: 90,
  };

  it("resolve corretamente estados ativo, selecionado, ferido, crítico, sem ações e derrotado", () => {
    const activeFlags = resolveSurvivorVisualFlags({
      ...baseState,
      isActiveTurn: true,
      isSelected: true,
    });
    assert.equal(activeFlags.isDefeated, false);
    assert.equal(activeFlags.isWounded, false);
    assert.equal(activeFlags.isExhausted, false);
    assert.equal(activeFlags.shortTag, "CLOVIS IRONHAND");
    assert.equal(activeFlags.statusHaloColor, "#f2c15a");
    assert.ok(activeFlags.accentEmissiveIntensity >= 0.4);

    const woundedExhausted = resolveSurvivorVisualFlags({
      ...baseState,
      health: 1,
      actionsRemaining: 0,
      isSelected: true,
    });
    assert.equal(woundedExhausted.isWounded, true);
    assert.equal(woundedExhausted.isCritical, true);
    assert.equal(woundedExhausted.isExhausted, true);
    assert.equal(woundedExhausted.statusHaloColor, "#7de0d0");

    const defeated = resolveSurvivorVisualFlags({
      ...baseState,
      health: 0,
      actionsRemaining: 2,
      isActiveTurn: true,
    });
    assert.equal(defeated.isDefeated, true);
    assert.equal(defeated.clampedActions, 0);
    assert.equal(defeated.animationKind, "defeated");
    assert.equal(defeated.accentEmissiveIntensity, 0);
    assert.notEqual(defeated.baseRingColor, baseState.playerColor);
  });

  it("converte QuarterTurn para rotation.y conforme Contrato Compartilhado 3D", () => {
    assert.equal(resolveFacingRadians(undefined, 0), 0);
    assert.ok(Math.abs(resolveFacingRadians(undefined, 90) - -Math.PI / 2) < 1e-6);
    assert.ok(Math.abs(resolveFacingRadians(undefined, 180) - -Math.PI) < 1e-6);
    assert.ok(Math.abs(resolveFacingRadians(undefined, 270) - (-3 * Math.PI) / 2) < 1e-6);
  });

  it("valida modelUrl e aplica fallback procedural quando ausente ou inválido", () => {
    assert.equal(isValidModelUrl(null), false);
    assert.equal(isValidModelUrl(""), false);
    assert.equal(isValidModelUrl("   "), false);
    assert.equal(isValidModelUrl("/assets/clovis.png"), false);
    assert.equal(isValidModelUrl("javascript:void(0).glb"), false);

    assert.equal(isValidModelUrl("/models/clovis.glb"), true);
    assert.equal(isValidModelUrl("/models/ann.gltf?v=2"), true);
    assert.equal(isValidModelUrl("data:model/gltf-binary;base64,AAAA"), true);

    assert.equal(
      resolveSurvivorVisualFlags(baseState, { modelUrl: "/assets/invalid.png" }).modelSource,
      "procedural",
    );
    assert.equal(
      resolveSurvivorVisualFlags(baseState, { modelUrl: "/models/clovis.glb" }).modelSource,
      "gltf",
    );
  });

  it("calcula amostras coerentes para animações move, attack, interact, damage e defeated", () => {
    const moveMid = computeAnimationSample("move", 0.5);
    assert.ok(moveMid.yOffset > 0.1);
    assert.equal(moveMid.active, true);

    assert.ok(computeAnimationSample("attack", 0.4).forwardOffset > 0.25);
    assert.ok(computeAnimationSample("interact", 0.5).pitchRad > 0.1);

    const damageStart = computeAnimationSample("damage", 0.15);
    assert.ok(damageStart.damageFlash > 0.7);
    assert.ok(damageStart.forwardOffset < 0);

    const defeatedEnd = computeAnimationSample("defeated", 1);
    assert.equal(defeatedEnd.yOffset, 0);
    assert.ok(defeatedEnd.pitchRad > 1.2);
    assert.equal(defeatedEnd.active, false);
  });

  it("deriva siglas legíveis e adapta CharacterSheetViewModel para SurvivorVisualState", () => {
    assert.equal(deriveShortTag("Baldric"), "BALDRIC");
    assert.equal(deriveShortTag("Ann", "AN"), "AN");

    const sheet: CharacterSheetViewCompatible = {
      characterId: "char-ann",
      name: "Ann",
      controllerId: "p2",
      zoneId: "tile-1:z0",
      health: 2,
      maxHealth: 3,
      actionsRemaining: 1,
      dangerLevel: "yellow",
      isActiveTurn: true,
    };
    const adapted = adaptCharacterSheetToVisualState(sheet, {
      playerColor: "#2fb5a0",
      isSelected: true,
      facing: 180,
    });

    assert.equal(adapted.entityId, "char-ann");
    assert.equal(adapted.isActiveTurn, true);
    assert.equal(adapted.isSelected, true);
    assert.equal(adapted.facing, 180);
    assert.equal(adapted.isDefeated, false);
  });
});

describe("modelos dos seis sobreviventes de Black Plague", () => {
  it("mantém rostos, membros e capas curvos com geometria válida e reciclável", async () => {
    const { createProceduralResourcePool } = await import("../proceduralAssets.ts");
    const pool = createProceduralResourcePool();
    const { head, arm, leg, cloak, swordBlade, basePlinth } = pool.geometries;
    assert.equal(head.type, "SphereGeometry");
    assert.equal(arm.type, "CapsuleGeometry");
    assert.equal(leg.type, "CapsuleGeometry");
    assert.equal(swordBlade.type, "ExtrudeGeometry");
    assert.ok(cloak.getAttribute("position").count > 150);
    assert.equal(cloak.getAttribute("position").count, cloak.getAttribute("normal").count);
    assert.ok(Array.from(cloak.getAttribute("normal").array).every((n) => Number.isFinite(n)));
    let disposals = 0;
    basePlinth.addEventListener("dispose", () => {
      disposals++;
    });
    pool.dispose();
    pool.dispose();
    assert.equal(disposals, 1);
  });

  it("associa os seis nomes a silhuetas, paletas e equipamentos distintos", async () => {
    const { SURVIVOR_MODEL_PRESETS } = await import("../constants.ts");
    const roster = ["clovis", "nelly", "samson", "ann", "baldric", "silas"];
    const models = roster.map((key) => SURVIVOR_MODEL_PRESETS[key]);
    assert.deepEqual(
      models.map((model) => model.archetype),
      ["warrior", "duelist", "smith", "cleric", "mage", "ranger"],
    );
    assert.deepEqual(
      models.map((model) => model.weapon),
      ["shield_sword", "dagger", "hammer", "sword", "staff", "bow"],
    );
    assert.equal(new Set(models.map((model) => model.palette.primary)).size, 6);
  });
});

describe("troca dinâmica de equipamentos e posturas sem remontagem (GltfSurvivorModel)", () => {
  it("não recarrega o GLB corporal ao alterar equippedHandItemIds ou activeStance", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const src = readFileSync(
      fileURLToPath(new URL("../GltfSurvivorModel.tsx", import.meta.url)),
      "utf8",
    );

    const glbEffectMatch = src.match(/loadModelWithAnimations\([\s\S]*?\}, \[([^\]]+)\]\)/);
    assert.ok(glbEffectMatch, "Efeito de carregamento do GLB não encontrado");
    const glbDeps = glbEffectMatch[1];
    assert.ok(
      !glbDeps.includes("equippedHandItemIds") &&
        !glbDeps.includes("equippedKey") &&
        !glbDeps.includes("activeStance"),
      `GLB corporal não pode depender de equipamentos ou postura (deps: ${glbDeps})`,
    );
    assert.ok(
      src.includes("resolveEquipmentStanceWithFallback"),
      "Deve derivar EquipmentStance a partir do inventário equipado",
    );
    assert.ok(
      src.includes("resolveEquipmentLoadoutWithFallback"),
      "Deve resolver equipamentos com prevenção de colisão",
    );
    assert.ok(
      /['"]setStance['"] in controller/.test(src),
      "Deve usar feature-detection seguro para controller.setStance",
    );
  });
});

const noopDamageFlash = () => {};

describe("animação de caminhada contínua entre zonas (SurvivorsLayer e survivorMotionHelpers)", () => {
  it("monta SurvivorMiniature diretamente em SurvivorsLayer com key=entityId para não teletransportar ao trocar de zona", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const src = readFileSync(
      fileURLToPath(new URL("../SurvivorGroup.tsx", import.meta.url)),
      "utf8",
    );
    const layerIdx = src.indexOf("export function SurvivorsLayer(");
    assert.ok(layerIdx !== -1, "SurvivorsLayer deve existir em SurvivorGroup.tsx");
    const layerBody = src.slice(layerIdx);

    assert.match(
      layerBody,
      /<SurvivorMiniature\s+key=\{entry\.state\.entityId\}/,
      "SurvivorsLayer deve renderizar SurvivorMiniature diretamente com key=entityId",
    );
    assert.ok(
      !layerBody.includes("<SurvivorGroup"),
      "SurvivorsLayer não pode aninhar SurvivorMiniature dentro de <SurvivorGroup key={zoneId}>, pois desmonta o personagem ao trocar de zona",
    );
  });

  it("interpola o movimento quadro a quadro com WALKING ativo em vez de teletransportar", async () => {
    const { enqueueWaypoints, stepSurvivorMotionFrame } =
      await import("../survivorMotionHelpers.ts");
    const { SURVIVOR_MODEL_PRESETS } = await import("../constants.ts");

    const root = new THREE.Group();
    const body = new THREE.Group();
    const currentPosRef = { current: new THREE.Vector3(0, 0, 0) };
    const initialQueue: THREE.Vector3[] = [];
    const waypointQueueRef = { current: initialQueue };
    const facingRef = { current: 0 };
    const lastDamageFlashRef = { current: 0 };
    const isMovingRef = { current: false };
    const animRef = {
      current: {
        kind: "idle" as const,
        eventId: null,
        elapsedMs: 0,
        durationMs: 300,
        active: false,
      },
    };

    const movingTransitions: boolean[] = [];
    let invalidations = 0;
    const onInvalidate = () => {
      invalidations += 1;
    };
    const onMovingChange = (moving: boolean) => {
      movingTransitions.push(moving);
    };

    const nextTarget = new THREE.Vector3(1.67, 0, 0);

    enqueueWaypoints(
      currentPosRef.current,
      nextTarget,
      undefined,
      false,
      root,
      waypointQueueRef,
      isMovingRef,
      onMovingChange,
    );

    assert.equal(isMovingRef.current, true);
    assert.deepEqual(movingTransitions, [true]);
    assert.equal(currentPosRef.current.x, 0, "Não deve teletransportar no enqueue");

    const state: SurvivorVisualState = {
      entityId: "silas",
      name: "Silas",
      controllerId: "p1",
      zoneId: "t0:ne",
      playerColor: "#50b87a",
      health: 3,
      maxHealth: 3,
      actionsRemaining: 2,
      maxActions: 3,
      dangerLevel: "blue",
      isActiveTurn: true,
      isSelected: true,
      facing: 0,
    };
    const model = SURVIVOR_MODEL_PRESETS.silas;
    const flags = resolveSurvivorVisualFlags(state, model);

    // Simula quadros de 1/60s até chegar
    let frames = 0;
    while (isMovingRef.current && frames < 120) {
      stepSurvivorMotionFrame(
        root,
        body,
        { currentPosRef, waypointQueueRef, facingRef, lastDamageFlashRef, isMovingRef, animRef },
        {
          state,
          model,
          flags,
          position: [1.67, 0, 0],
          targetFacingRad: 0,
          reducedMotion: false,
          moveLerpSpeed: 4.2,
          invalidate: onInvalidate,
        },
        1 / 60,
        onMovingChange,
        noopDamageFlash,
      );
      frames += 1;
    }

    assert.ok(frames >= 15, `Caminhada deve levar múltiplos frames (levou ${frames})`);
    assert.ok(invalidations >= 14, `Deve solicitar re-render em cada frame da caminhada`);
    assert.equal(isMovingRef.current, false);
    assert.deepEqual(movingTransitions, [true, false]);
    assert.ok(Math.abs(root.position.x - 1.67) < 0.01);
  });

  it("percorre cada bloco intermediário na ordem exata em movimento diagonal (sem atravessar parede)", async () => {
    const { enqueueWaypoints, stepSurvivorMotionFrame } =
      await import("../survivorMotionHelpers.ts");
    const { SURVIVOR_MODEL_PRESETS } = await import("../constants.ts");

    const root = new THREE.Group();
    const body = new THREE.Group();
    // Origem em t0:nw (-2, 0, -2), intermediário t0:n (0, 0, -2), destino final t0:c (0, 0, 0)
    const currentPosRef = { current: new THREE.Vector3(-2, 0, -2) };
    const initialQueue: THREE.Vector3[] = [];
    const waypointQueueRef = { current: initialQueue };
    const facingRef = { current: 0 };
    const lastDamageFlashRef = { current: 0 };
    const isMovingRef = { current: false };
    const animRef = {
      current: {
        kind: "idle" as const,
        eventId: null,
        elapsedMs: 0,
        durationMs: 300,
        active: false,
      },
    };
    const onMovingChange = noopDamageFlash;
    const onInvalidate = noopDamageFlash;

    enqueueWaypoints(
      currentPosRef.current,
      new THREE.Vector3(0, 0, 0),
      [[0, 0, -2]],
      false,
      root,
      waypointQueueRef,
      isMovingRef,
      onMovingChange,
    );

    const state: SurvivorVisualState = {
      entityId: "clovis",
      name: "Clovis",
      controllerId: "p1",
      zoneId: "t0:c",
      playerColor: "#d4a65a",
      health: 3,
      maxHealth: 3,
      actionsRemaining: 1,
      maxActions: 3,
      dangerLevel: "blue",
      isActiveTurn: true,
      isSelected: true,
      facing: 0,
      pathWaypoints: [[0, 0, -2]],
    };
    const model = SURVIVOR_MODEL_PRESETS.clovis;
    const flags = resolveSurvivorVisualFlags(state, model);

    let frames = 0;
    let reachedCorner = false;
    while (isMovingRef.current && frames < 240) {
      stepSurvivorMotionFrame(
        root,
        body,
        { currentPosRef, waypointQueueRef, facingRef, lastDamageFlashRef, isMovingRef, animRef },
        {
          state,
          model,
          flags,
          position: [0, 0, 0],
          targetFacingRad: 0,
          reducedMotion: false,
          moveLerpSpeed: 4.2,
          invalidate: onInvalidate,
        },
        1 / 60,
        onMovingChange,
        noopDamageFlash,
      );
      if (Math.hypot(root.position.x - 0, root.position.z - -2) < 0.05) {
        reachedCorner = true;
      }
      // Nunca deve entrar no quadrante diagonal proibitivo (x < -0.15 && z > -1.85)
      assert.ok(
        !(root.position.x < -0.15 && root.position.z > -1.85),
        `Personagem cortou pela diagonal atravessando parede em (${root.position.x.toFixed(2)}, ${root.position.z.toFixed(2)})`,
      );
      frames += 1;
    }

    assert.equal(reachedCorner, true, "Personagem deve passar pelo bloco intermediário t0:n");
    assert.ok(Math.abs(root.position.x - 0) < 0.01);
    assert.ok(Math.abs(root.position.z - 0) < 0.01);
  });

  it("teletransporta instantaneamente ao entrar ou sair de criptas (vault:*) sem atravessar o mapa", async () => {
    const { enqueueWaypoints, shouldTeleportZoneTransition } =
      await import("../survivorMotionHelpers.ts");

    assert.equal(shouldTeleportZoneTransition("t0:ne", "vault:yellow"), true);
    assert.equal(shouldTeleportZoneTransition("vault:yellow", "t0:ne"), true);
    assert.equal(shouldTeleportZoneTransition("vault:yellow", "vault:violet"), true);
    assert.equal(shouldTeleportZoneTransition("t0:nw", "t0:n"), false);
    assert.equal(shouldTeleportZoneTransition("vault:yellow", "vault:yellow"), false);

    const root = new THREE.Group();
    const currentPosRef = { current: new THREE.Vector3(-4, 0, -2) };
    const waypointQueueRef = { current: [new THREE.Vector3(-2, 0, -2)] };
    const isMovingRef = { current: true };
    const vaultTarget = new THREE.Vector3(14, 0, 3);

    enqueueWaypoints(
      currentPosRef.current,
      vaultTarget,
      undefined,
      shouldTeleportZoneTransition("t0:ne", "vault:yellow"),
      root,
      waypointQueueRef,
      isMovingRef,
      noopDamageFlash,
    );

    assert.equal(isMovingRef.current, false);
    assert.equal(waypointQueueRef.current.length, 0);
    assert.deepEqual([root.position.x, root.position.y, root.position.z], [14, 0, 3]);
    assert.deepEqual(
      [currentPosRef.current.x, currentPosRef.current.y, currentPosRef.current.z],
      [14, 0, 3],
    );
  });

  it("não reaplica pathWaypoints antigos quando o personagem apenas ajusta slot na mesma zona", async () => {
    const { enqueueWaypoints, resolveTransitionWaypoints } =
      await import("../survivorMotionHelpers.ts");

    const staleWaypoints = [[0, 0, -2] as const];

    // Mesma zona (ex.: outro sobrevivente entrou no quadrado e mudou o slot de Clovis): ignora waypoints antigos
    assert.equal(resolveTransitionWaypoints("t0:c", "t0:c", staleWaypoints), undefined);
    // Troca de zona normal: preserva waypoints intermediários
    assert.deepEqual(resolveTransitionWaypoints("t0:nw", "t0:c", staleWaypoints), staleWaypoints);
    // Transição de cripta: ignora waypoints
    assert.equal(resolveTransitionWaypoints("t0:ne", "vault:yellow", staleWaypoints), undefined);

    const root = new THREE.Group();
    const currentPosRef = { current: new THREE.Vector3(0, 0, 0) };
    const waypointQueueRef = { current: [] as THREE.Vector3[] };
    const isMovingRef = { current: false };
    const reflowSlotTarget = new THREE.Vector3(-0.28, 0, 0.12);

    enqueueWaypoints(
      currentPosRef.current,
      reflowSlotTarget,
      resolveTransitionWaypoints("t0:c", "t0:c", staleWaypoints),
      false,
      root,
      waypointQueueRef,
      isMovingRef,
      noopDamageFlash,
    );

    // Fila deve conter apenas o novo slot dentro da mesma zona, sem voltar para (0, 0, -2)
    assert.equal(waypointQueueRef.current.length, 1);
    assert.deepEqual(
      [waypointQueueRef.current[0].x, waypointQueueRef.current[0].y, waypointQueueRef.current[0].z],
      [-0.28, 0, 0.12],
    );
  });
});
