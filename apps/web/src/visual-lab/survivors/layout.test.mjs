import {test} from 'node:test'
import assert from 'node:assert/strict'
import {formationOffset} from './layout.ts'

test('a base fica centrada e grupos de até seis ocupam posições distintas',()=>{
  assert.deepEqual(formationOffset(0,1),[0,0])
  for(let count=2;count<=6;count++){
    const slots=Array.from({length:count},(_,i)=>formationOffset(i,count))
    slots.forEach(([x,z],i)=>{
      assert.ok(Math.hypot(x,z)+0.47<=2)
      for(const [u,v] of slots.slice(i+1)) assert.ok(Math.hypot(x-u,z-v)>=0.94)
    })
  }
})
