import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import { computeEdgeMidpoint, computeMarkerOffset } from "../positioning.ts";
import {
  classifyDiceRolls,
  formatDiceTraySummary,
  getDeterministicSpinFace,
  getDoorVisualState,
} from "../stateMapping.ts";
import {
  DEFAULT_TILE_SIZE,
  FLAT_TOKEN_BASE_Y,
  TABLETOP_SURFACE_Y,
  type ZoneWorldBounds,
} from "../types.ts";

function makeZone(
  zoneId: string,
  x: number,
  z: number,
  width: number = DEFAULT_TILE_SIZE,
  depth: number = DEFAULT_TILE_SIZE,
): ZoneWorldBounds {
  return {
    zoneId,
    tileId: `tile-${zoneId}`,
    center: [x, 0, z],
    width,
    depth,
  };
}

describe("computeEdgeMidpoint e orientação de DoorMarker3D", () => {
  it("calcula ponto médio e rotação PI/2 para zonas adjacentes horizontais (Oeste-Leste)", () => {
    const west = makeZone("z-west", -2.5, 0);
    const east = makeZone("z-east", 2.5, 0);

    const result = computeEdgeMidpoint(west, east);

    assert.equal(result.axis, "horizontal");
    assert.deepEqual(result.position, [0, TABLETOP_SURFACE_Y, 0]);
    assert.ok(Math.abs(result.rotationY - Math.PI / 2) < 1e-6);
    assert.deepEqual(result.normal, [1, 0, 0]);
    assert.equal(result.span, DEFAULT_TILE_SIZE);
  });

  it("calcula ponto médio e rotação 0 para zonas adjacentes verticais (Norte-Sul)", () => {
    const north = makeZone("z-north", 0, -2.5);
    const south = makeZone("z-south", 0, 2.5);

    const result = computeEdgeMidpoint(north, south);

    assert.equal(result.axis, "vertical");
    assert.deepEqual(result.position, [0, TABLETOP_SURFACE_Y, 0]);
    assert.equal(result.rotationY, 0);
    assert.deepEqual(result.normal, [0, 0, 1]);
    assert.equal(result.span, DEFAULT_TILE_SIZE);
  });

  it("alinha a porta na aresta real mesmo quando zonas têm larguras assimétricas", () => {
    const narrow = makeZone("z-narrow", -3, 0, 2, 5);
    const wide = makeZone("z-wide", 0.5, 0, 5, 5);

    const result = computeEdgeMidpoint(narrow, wide);

    assert.equal(result.axis, "horizontal");
    assert.deepEqual(result.position, [-2, 0, 0]);
    assert.ok(Math.abs(result.rotationY - Math.PI / 2) < 1e-6);
  });

  it("respeita elevação customizada e retorna orientação coerente para diagonal", () => {
    const nw = makeZone("z-nw", -2.5, -2.5);
    const se = makeZone("z-se", 2.5, 2.5);

    const result = computeEdgeMidpoint(nw, se, FLAT_TOKEN_BASE_Y);

    assert.equal(result.axis, "diagonal");
    assert.deepEqual(result.position, [0, FLAT_TOKEN_BASE_Y, 0]);
    assert.ok(Math.abs(result.rotationY - Math.PI / 4) < 1e-6);
  });

  it("diferencia visual e simbolicamente os 3 estados de porta (open, closed, locked)", () => {
    const open = getDoorVisualState("open");
    const closed = getDoorVisualState("closed");
    const locked = getDoorVisualState("locked");

    assert.equal(open.canRequestOpen, false);
    assert.ok(open.leafOpenAngle > 0);
    assert.equal(open.symbol, "open_arch");

    assert.equal(closed.canRequestOpen, true);
    assert.equal(closed.leafOpenAngle, 0);
    assert.equal(closed.symbol, "closed_latch");

    assert.equal(locked.canRequestOpen, false);
    assert.equal(locked.leafOpenAngle, 0);
    assert.equal(locked.symbol, "locked_padlock");

    assert.notEqual(open.accentColor, closed.accentColor);
    assert.notEqual(closed.accentColor, locked.accentColor);
    assert.notEqual(open.symbolGlyph, locked.symbolGlyph);
  });
});

describe("computeMarkerOffset", () => {
  it("posiciona slots nomeados dentro dos limites da zona na elevação informada", () => {
    const zone = makeZone("z-center", 5, -5, 5, 5);

    const center = computeMarkerOffset(zone, "center");
    const north = computeMarkerOffset(zone, "north", { elevationY: FLAT_TOKEN_BASE_Y });
    const southeast = computeMarkerOffset(zone, "southeast", { elevationY: FLAT_TOKEN_BASE_Y });

    assert.deepEqual(center, [5, 0, -5]);
    assert.equal(north[0], 5);
    assert.equal(north[1], FLAT_TOKEN_BASE_Y);
    assert.ok(north[2] < -5 && north[2] > -7.5);
    assert.ok(southeast[0] > 5 && southeast[0] < 7.5);
    assert.ok(southeast[2] > -5 && southeast[2] < -2.5);
  });

  it("distribui múltiplos marcadores em anel sem sobreposição", () => {
    const zone = makeZone("z-ring", 0, 0, 5, 5);
    const p0 = computeMarkerOffset(zone, "center", { ringIndex: 0, ringCount: 4 });
    const p1 = computeMarkerOffset(zone, "center", { ringIndex: 1, ringCount: 4 });
    const p2 = computeMarkerOffset(zone, "center", { ringIndex: 2, ringCount: 4 });

    assert.notDeepEqual(p0, p1);
    assert.notDeepEqual(p1, p2);
    assert.notDeepEqual(p0, p2);
  });
});

describe("classifyDiceRolls (DiceTrayOverlay determinística)", () => {
  it("classifica acertos e erros para limiares de 2+ até 6+ preservando ordem e valores exatos do servidor", () => {
    const serverRolls = [1, 6, 3, 2, 5, 4] as const;

    for (let threshold = 2; threshold <= 6; threshold++) {
      const expectedHits = serverRolls.filter((r) => r >= threshold).length;
      const result = classifyDiceRolls(serverRolls, threshold, expectedHits);

      assert.equal(result.threshold, threshold);
      assert.equal(result.totalDice, serverRolls.length);
      assert.equal(result.computedHits, expectedHits);
      assert.equal(result.serverHits, expectedHits);
      assert.equal(result.hitsMatchServer, true);
      assert.deepEqual(
        result.dice.map((d) => d.value),
        [...serverRolls],
      );
      assert.deepEqual(
        result.dice.map((d) => d.isHit),
        serverRolls.map((r) => r >= threshold),
      );
      assert.deepEqual(
        result.dice.map((d) => d.outcome),
        serverRolls.map((r) => (r >= threshold ? "hit" : "miss")),
      );
    }
  });

  it("suporta effectiveRolls sem alterar os valores brutos confirmados pelo servidor", () => {
    const result = classifyDiceRolls([3, 2, 5], 4, 2, [4, 3, 6]);

    assert.deepEqual(
      result.dice.map((d) => d.value),
      [3, 2, 5],
    );
    assert.deepEqual(
      result.dice.map((d) => d.effectiveValue),
      [4, 3, 6],
    );
    assert.deepEqual(
      result.dice.map((d) => d.isHit),
      [true, false, true],
    );
    assert.equal(result.computedHits, 2);
    assert.equal(result.hitsMatchServer, true);
  });

  it("mantém determinismo na sequência cosmética de giro sem Math.random", () => {
    const firstPass = [0, 1, 2, 3].map((idx) => getDeterministicSpinFace(idx, 4, 5, 6));
    const secondPass = [0, 1, 2, 3].map((idx) => getDeterministicSpinFace(idx, 4, 5, 6));

    assert.deepEqual(firstPass, secondPass);
    for (const face of firstPass) {
      assert.ok(face >= 1 && face <= 6);
    }
  });

  it("formatDiceTraySummary combina resumo de combate, estado de rolagem, bloqueio por armadura e rolagem de porta", () => {
    const hitClassification = classifyDiceRolls([2, 5, 6], 4, 2);
    const rollingSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: "Short Sword",
        totalDamage: 2,
        armorBlocked: false,
        eliminatedCount: 1,
        eliminatedNames: ["Lerdo"],
        xpGained: 1,
      },
      true,
    );
    assert.equal(rollingSummary.frameVariant, "bronze");
    assert.equal(rollingSummary.showGlow, false);

    const hitSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: "Short Sword",
        totalDamage: 2,
        armorBlocked: false,
        eliminatedCount: 1,
        eliminatedNames: ["Lerdo"],
        xpGained: 1,
      },
      false,
    );
    assert.equal(hitSummary.frameVariant, "bronze");
    assert.equal(hitSummary.showGlow, true);
    assert.equal(hitSummary.thresholdLabel, "4+");
    assert.equal(hitSummary.hitsLabel, "2 acertos");
    assert.equal(hitSummary.damageLabel, "2 de dano");
    assert.equal(hitSummary.eliminatedLabel, "Eliminado: Lerdo");
    assert.equal(hitSummary.xpLabel, "+1 XP");

    const missClassification = classifyDiceRolls([3], 4, 0);
    const missSummary = formatDiceTraySummary(
      missClassification,
      {
        weaponName: "Short Sword",
        totalDamage: 0,
        armorBlocked: false,
        eliminatedCount: 0,
        xpGained: 0,
      },
      false,
    );
    assert.equal(missSummary.frameVariant, "crimson");
    assert.equal(missSummary.showGlow, false);
    assert.equal(missSummary.hitsLabel, "0 acertos");
    assert.equal(missSummary.eliminatedLabel, null);

    const blockedSummary = formatDiceTraySummary(
      hitClassification,
      {
        weaponName: "Short Sword",
        totalDamage: 0,
        armorBlocked: true,
        eliminatedCount: 0,
        xpGained: 0,
      },
      false,
    );
    assert.equal(blockedSummary.frameVariant, "crimson");
    assert.equal(blockedSummary.showGlow, false);
    assert.equal(blockedSummary.damageLabel, "Bloqueado por armadura (0 de dano)");

    const doorSummary = formatDiceTraySummary(classifyDiceRolls([5], 4, 1), undefined, false);
    assert.equal(doorSummary.frameVariant, "bronze");
    assert.equal(doorSummary.showGlow, true);
    assert.equal(doorSummary.damageLabel, null);
    assert.equal(doorSummary.xpLabel, null);
  });

  it("regressão: GameTable3D renderiza apenas o DiceTrayOverlay animado (sem CombatResultBanner duplicado)", () => {
    const gameTableSource = readFileSync(
      fileURLToPath(new URL("../../../GameTable3D.tsx", import.meta.url)),
      "utf8",
    );
    assert.equal(/<DiceTrayOverlay\b/.test(gameTableSource), true);
    assert.equal(/<CombatResultBanner\b/.test(gameTableSource), false);
  });

  it("regressão: DiceTrayOverlay usa bandeja SVG animada sem montar segundo Canvas WebGPU, fecha com Escape e oferece botão inferior", () => {
    const overlaySource = readFileSync(
      fileURLToPath(new URL("../DiceTrayOverlay.tsx", import.meta.url)),
      "utf8",
    );
    assert.equal(overlaySource.includes('event.key === "Escape"'), true);
    assert.equal(overlaySource.includes('shortcut="Esc"'), true);
    assert.equal(overlaySource.includes("<Dice3DCanvas"), false);
    assert.equal(overlaySource.includes("<DiceFallback2DGrid"), true);
  });
});
