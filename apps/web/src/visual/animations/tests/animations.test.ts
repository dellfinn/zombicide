import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import * as THREE from 'three'

import { CharacterAnimationController } from '../AnimationController.ts'

function makeClip(name: string, duration = 0.5): THREE.AnimationClip {
  const track = new THREE.NumberKeyframeTrack('.position[y]', [0, duration], [0, 0.1])
  return new THREE.AnimationClip(name, duration, [track])
}

describe('CharacterAnimationController', () => {
  it('reproduz ciclos em loop, clipes pontuais uma vez com retorno automático ao repouso e trata fallback', () => {
    const root = new THREE.Group()
    const clips = [
      makeClip('repouso', 1.0),
      makeClip('andar', 0.8),
      makeClip('atacar', 0.2),
      makeClip('morrer', 0.2),
    ]

    const ctrl = new CharacterAnimationController(root, clips, {
      defaultFadeSec: 0,
      idlePhaseOffsetSec: 0.25,
    })

    assert.equal(ctrl.transitionTo('IDLE'), true)
    assert.equal(ctrl.getState(), 'IDLE')
    assert.equal(ctrl.getCurrentClipName(), 'repouso')
    assert.equal(ctrl.isAnimating(), true)

    // Fallback: RUNNING sem clipe 'correr' usa 'andar'
    assert.equal(ctrl.transitionTo('RUNNING'), true)
    assert.equal(ctrl.getCurrentClipName(), 'andar')

    // One-shot ATTACKING retorna automaticamente para IDLE ao concluir
    let completed = false
    assert.equal(
      ctrl.transitionTo('ATTACKING', {
        onComplete: () => {
          completed = true
        },
      }),
      true,
    )
    assert.equal(ctrl.getCurrentClipName(), 'atacar')
    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05)
    }
    assert.equal(completed, true)
    assert.equal(ctrl.getState(), 'IDLE')

    // Pause / Resume / Speed
    ctrl.pause()
    assert.equal(ctrl.isPaused(), true)
    assert.equal(ctrl.isAnimating(), false)
    ctrl.resume()
    assert.equal(ctrl.isAnimating(), true)
    ctrl.setSpeed(1.5)

    // DYING transiciona para DEAD sem voltar a IDLE
    ctrl.transitionTo('DYING')
    for (let i = 0; i < 6; i += 1) {
      ctrl.update(0.05)
    }
    assert.equal(ctrl.getState(), 'DEAD')

    ctrl.dispose()
    assert.equal(ctrl.isAnimating(), false)
  })
})
