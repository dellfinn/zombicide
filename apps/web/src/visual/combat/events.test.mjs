import test from 'node:test'
import assert from 'node:assert/strict'
import {describe} from './events.ts'

test('distingue erro, defesa e dano sem sortear resultados',()=>{
  const e={type:'ATTACK_RESOLVED',weaponId:'wand',targetEnemyId:'e1',totalDamage:0,roll:{hits:0,effectiveRolls:[2]}}
  assert.match(describe(e),/Errou/)
  const hit={...e,roll:{hits:1,effectiveRolls:[5]}}
  assert.match(describe({...hit,armorBlocked:true}),/Bloqueado/)
  assert.match(describe({...hit,totalDamage:2}),/2 de dano/)
  assert.equal(describe({type:'ATTACK_REJECTED',reason:'Fora de alcance'}),'Fora de alcance')
})
