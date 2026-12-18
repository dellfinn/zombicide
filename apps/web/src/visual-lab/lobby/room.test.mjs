import test from 'node:test'
import assert from 'node:assert/strict'
import {roomCode,inviteUrl,newRoom} from './room.ts'
test('C05 · valida e normaliza códigos aceitos pelo servidor',()=>{
  assert.equal(roomCode('  AB-7 '),'ab-7')
  for(const bad of ['','a#b','ab','x'.repeat(33),'a/b']) assert.equal(roomCode(bad),null)
  assert.equal(roomCode('x'.repeat(32)),'x'.repeat(32))
  assert.match(newRoom(),/^[a-f0-9]{12}$/)
})
test('C05 · o link descarta parâmetros e fragmentos antigos',()=>{
  assert.equal(inviteUrl('https://example.org/game/?token=xyz#private','TESTE'),'https://example.org/game/?sala=teste&mesa=3d')
  assert.throws(()=>inviteUrl('https://example.org','#!'))
})
