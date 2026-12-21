import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";

import { CharacterAnimationController } from "../AnimationController.ts";

function makeClip(name: string, duration = 0.5): THREE.AnimationClip {
  const track = new THREE.NumberKeyframeTrack(".position[y]", [0, duration], [0, 0.1]);
  return new THREE.AnimationClip(name, duration, [track]);
}

describe("CharacterAnimationController", () => {
  it("reproduz ciclos em loop, clipes pontuais uma vez com retorno automático ao repouso e trata fallback", () => {
    const root = new THREE.Group();
    const clips = [
      makeClip("repouso", 1.0),
      makeClip("andar", 0.8),
      makeClip("atacar", 0.2),
      makeClip("morrer", 0.2),
    ];

    const ctrl = new CharacterAnimationController(root, clips, {
      defaultFadeSec: 0,
      idlePhaseOffsetSec: 0.25,
    });

    assert.equal(ctrl.getStance(), "unarmed");
    assert.equal(ctrl.transitionTo("IDLE"), true);
    assert.equal(ctrl.getState(), "IDLE");
    assert.equal(ctrl.getCurrentClipName(), "repouso");
    assert.equal(ctrl.isAnimating(), true);

    // Fallback: RUNNING sem clipe 'correr' usa 'andar'
    assert.equal(ctrl.transitionTo("RUNNING"), true);
    assert.equal(ctrl.getCurrentClipName(), "andar");

    // One-shot ATTACKING retorna automaticamente para IDLE ao concluir
    let completed = false;
    assert.equal(
      ctrl.transitionTo("ATTACKING", {
        onComplete: () => {
          completed = true;
        },
      }),
      true,
    );
    assert.equal(ctrl.getCurrentClipName(), "atacar");
    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(completed, true);
    assert.equal(ctrl.getState(), "IDLE");

    // Pause / Resume / Speed
    ctrl.pause();
    assert.equal(ctrl.isPaused(), true);
    assert.equal(ctrl.isAnimating(), false);
    ctrl.resume();
    assert.equal(ctrl.isAnimating(), true);
    ctrl.setSpeed(1.5);

    // DYING transiciona para DEAD sem voltar a IDLE
    ctrl.transitionTo("DYING");
    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(ctrl.getState(), "DEAD");

    ctrl.dispose();
    assert.equal(ctrl.isAnimating(), false);
  });

  it("resolve clipes por postura, faz cross-fade em IDLE/WALKING/RUNNING e respeita loop em prefixos", () => {
    const root = new THREE.Group();
    const clips = [
      makeClip("repouso", 1.0),
      makeClip("andar", 0.8),
      makeClip("atacar", 0.2),
      makeClip("morrer", 0.2),
      makeClip("repouso_bow", 1.0),
      makeClip("andar_bow", 0.8),
      makeClip("atacar_bow", 0.2),
      makeClip("repouso_sword_1h", 1.0),
      makeClip("atacar_sword_1h", 0.2),
    ];

    const ctrl = new CharacterAnimationController(root, clips, {
      defaultFadeSec: 0.1,
      initialStance: "unarmed",
    });

    assert.equal(ctrl.transitionTo("IDLE"), true);
    assert.equal(ctrl.getCurrentClipName(), "repouso");

    // Troca de postura durante IDLE faz cross-fade para repouso_bow
    assert.equal(ctrl.setStance("bow", { fadeInSec: 0.12 }), true);
    assert.equal(ctrl.getStance(), "bow");
    assert.equal(ctrl.getCurrentClipName(), "repouso_bow");

    // Clipe modular com prefixo de loop não retorna para IDLE após múltiplos updates
    for (let i = 0; i < 30; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(ctrl.getState(), "IDLE");
    assert.equal(ctrl.getCurrentClipName(), "repouso_bow");

    // play() direto com clipe modular também detecta loop automaticamente
    assert.equal(ctrl.play("andar_bow", { fadeInSec: 0 }), true);
    for (let i = 0; i < 25; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(ctrl.getCurrentClipName(), "andar_bow");

    // sword_shield sem clipe específico cai em sword_1h antes do base
    assert.equal(ctrl.transitionTo("IDLE"), true);
    assert.equal(ctrl.setStance("sword_shield"), true);
    assert.equal(ctrl.getCurrentClipName(), "repouso_sword_1h");

    // Mudar postura durante ATTACKING adia a troca visual até retornar a IDLE
    assert.equal(ctrl.transitionTo("ATTACKING", { fadeInSec: 0 }), true);
    assert.equal(ctrl.getCurrentClipName(), "atacar_sword_1h");
    assert.equal(ctrl.setStance("bow"), false);
    assert.equal(ctrl.getStance(), "bow");
    assert.equal(ctrl.getCurrentClipName(), "atacar_sword_1h");

    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(ctrl.getState(), "IDLE");
    assert.equal(ctrl.getCurrentClipName(), "repouso_bow");

    // DYING / DEAD nunca são interrompidos por setStance
    assert.equal(ctrl.transitionTo("DYING", { fadeInSec: 0 }), true);
    assert.equal(ctrl.setStance("sword_1h"), false);
    assert.equal(ctrl.getState(), "DYING");
    assert.equal(ctrl.getCurrentClipName(), "morrer");

    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05);
    }
    assert.equal(ctrl.getState(), "DEAD");
    assert.equal(ctrl.setStance("magic"), false);
    assert.equal(ctrl.getState(), "DEAD");

    ctrl.dispose();
  });

  it("mantém fallback seguro para zumbis sem clipes de postura", () => {
    const root = new THREE.Group();
    const zombieClips = [
      makeClip("repouso", 1.0),
      makeClip("andar", 0.8),
      makeClip("atacar", 0.3),
      makeClip("morrer", 0.3),
    ];

    const ctrl = new CharacterAnimationController(root, zombieClips, {
      defaultFadeSec: 0,
      initialStance: "bow",
    });

    assert.equal(ctrl.transitionTo("IDLE"), true);
    assert.equal(ctrl.getCurrentClipName(), "repouso");
    assert.equal(ctrl.setStance("sword_shield"), false);
    assert.equal(ctrl.getCurrentClipName(), "repouso");
    assert.equal(ctrl.transitionTo("ATTACKING"), true);
    assert.equal(ctrl.getCurrentClipName(), "atacar");

    ctrl.dispose();
  });
});
