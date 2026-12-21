import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";

import { CharacterAnimationController } from "../AnimationController.ts";

function makeClip(name: string, duration = 0.4): THREE.AnimationClip {
  const track = new THREE.NumberKeyframeTrack(".position[y]", [0, duration], [0, 0.1]);
  return new THREE.AnimationClip(name, duration, [track]);
}

describe("CharacterAnimationController weapon clip priority", () => {
  it("prioriza clipe específico do armamento ativo via setEquippedItems", () => {
    const root = new THREE.Group();
    const clips = [
      makeClip("repouso"),
      makeClip("andar"),
      makeClip("correr"),
      makeClip("atacar"),
      makeClip("magia"),
      makeClip("repouso_heavy_2h"),
      makeClip("andar_heavy_2h"),
      makeClip("atacar_heavy_2h"),
      makeClip("atacar_great_sword"),
      makeClip("repouso_sword_1h"),
      makeClip("atacar_sword_1h"),
      makeClip("atacar_dual_dagger"),
      makeClip("repouso_magic"),
      makeClip("magia_magic"),
      makeClip("magia_scroll"),
    ];

    const ctrl = new CharacterAnimationController(root, clips, {
      defaultFadeSec: 0,
      initialEquippedItemIds: ["espada-longa"],
    });

    assert.equal(ctrl.getStance(), "heavy_2h");
    assert.equal(ctrl.transitionTo("IDLE"), true);
    assert.equal(ctrl.getCurrentClipName(), "repouso_heavy_2h");
    assert.equal(ctrl.transitionTo("WALKING"), true);
    assert.equal(ctrl.getCurrentClipName(), "andar_heavy_2h");
    assert.equal(ctrl.transitionTo("ATTACKING"), true);
    assert.equal(ctrl.getCurrentClipName(), "atacar_great_sword");

    ctrl.transitionTo("IDLE");
    assert.equal(ctrl.setEquippedItems(["adaga", "adaga"]), true);
    assert.equal(ctrl.getStance(), "sword_1h");
    assert.equal(ctrl.getCurrentClipName(), "repouso_sword_1h");
    assert.equal(ctrl.transitionTo("ATTACKING"), true);
    assert.equal(ctrl.getCurrentClipName(), "atacar_dual_dagger");

    ctrl.transitionTo("IDLE");
    assert.equal(ctrl.setEquippedItems(["pergaminho-feitico"]), true);
    assert.equal(ctrl.getStance(), "magic");
    assert.equal(ctrl.getCurrentClipName(), "repouso_magic");
    assert.equal(ctrl.transitionTo("CASTING"), true);
    assert.equal(ctrl.getCurrentClipName(), "magia_scroll");

    ctrl.dispose();
  });
});
