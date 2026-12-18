import test from 'node:test'
import assert from 'node:assert/strict'
import {intentOf} from './types.ts'

test('marcador só emite intenção quando visível, clicável e sem arraste',()=>{
  const door=Object.freeze({id:'d',kind:'door',state:'closed',position:[0,0,0],interactive:true})
  assert.deepEqual(intentOf(door,1),{id:'d',kind:'door'})
  assert.equal(intentOf(door,9),null)
  assert.equal(intentOf({...door,visible:false},0),null)
  assert.equal(intentOf({...door,interactive:false},0),null)
  assert.equal(intentOf({...door,interactive:undefined},0),null)
  assert.equal(door.state,'closed')
})
