import test from 'node:test'
import assert from 'node:assert/strict'
import { faces, validRoll } from './faces.ts'
test('D6: cada face aponta para frente após a rotação inversa',()=>{
  for(const [i,face] of faces.entries()){
    assert.equal(face.pips.length,i+1)
    assert.equal(new Set(face.pips).size,i+1)
    const opposite=faces[5-i]
    const angle=Math.abs(face.x-opposite.x)+Math.abs(face.y-opposite.y)
    assert.equal(angle,180)
    const x=face.x*Math.PI/180,y=face.y*Math.PI/180
    const z=Math.cos(x)*Math.cos(y)
    assert.ok(Math.abs(z*z+Math.sin(x)**2+Math.sin(y)**2-1)<1e-8)
  }
})
test('aceita repetições, recusa valores impossíveis',()=>{
  assert.ok(validRoll([2,5,6,1,1,2]))
  for(const v of [0,7,1.5,NaN,Infinity])assert.equal(validRoll([1,v]),false)
})
