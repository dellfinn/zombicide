import test from 'node:test'
import assert from 'node:assert/strict'
import {createDefaultGridGraph} from '../../../../../packages/engine/engine.ts'
import {zonePoint, inspectZone} from './layout.ts'

test('C02 posiciona zonas lógicas na mesa e rejeita IDs fora da grade',()=>{
  assert.deepEqual(zonePoint('z0'),[-4,0.025,-4])
  assert.deepEqual(zonePoint('z4'),[0,0.025,0])
  assert.equal(zonePoint('z9'),null)
})
test('C02 mostra caminho sem permitir múltiplos passos em um clique',()=>{
  const graph=createDefaultGridGraph()
  assert.equal(inspectZone(graph,'z0','z1').cost,1)
  assert.equal(inspectZone(graph,'z0','z8').cost,null)
  assert.equal(inspectZone(graph,'z0','z8').path.length,5)
})
