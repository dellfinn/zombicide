import test from 'node:test'
import assert from 'node:assert/strict'
import {tileToWorld,worldToTile,faceSize} from './layout.ts'

test('C01 mantém o centro e transforma os conectores nos dois sentidos',()=>{
  for(const rotation of [0,90,180,270,360,-90]){
    const tile={x:6,z:-7,rotation}
    assert.deepEqual(tileToWorld(tile,0,0),[6,-7])
    const [x,z]=tileToWorld(tile,1,2)
    assert.deepEqual(worldToTile(tile,x,z),[1,2])
  }
  assert.deepEqual(tileToWorld({x:0,z:0,rotation:90},0,-2),[2,0])
})
test('C01 preserva a proporção de um recorte',()=>{
  assert.deepEqual(faceSize(4,349,282),[4,4*282/349])
  assert.deepEqual(faceSize(4,500,500),[4,4])
})
