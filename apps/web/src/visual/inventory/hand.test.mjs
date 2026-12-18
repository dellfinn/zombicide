import test from 'node:test'
import assert from 'node:assert/strict'
import {handView} from './hand.ts'
test('distingue cópias sem inventar IDs físicos ou alterar a mão',()=>{
 const source=Object.freeze(['Sino','Sino'])
 const cards=handView(source)
 assert.notEqual(cards[0].key,cards[1].key)
 assert.equal(cards[0].id,undefined)
 assert.deepEqual(source,['Sino','Sino'])
})
test('mantém IDs recebidos e resolve nomes do acervo',()=>{
 const cards=handView(['E01','E02','outro'],['c1','c2','c3'])
 assert.equal(cards[1].id,'c2')
 assert.equal(cards[0].name,'Aaahh!!')
 assert.equal(cards[2].name,'outro')
})
