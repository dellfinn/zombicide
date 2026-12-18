import type {CombatEvent,AttackKind} from '../../../../../packages/engine/combat'
export interface Cue {
  id:string
  event:CombatEvent
  effect?:AttackKind|'fire'
}

export function describe(event:CombatEvent){
  switch(event.type){
    case 'ATTACK_RESOLVED': {
      const verdict=event.armorBlocked?'Bloqueado':event.roll.hits===0?'Errou':event.totalDamage+' de dano'
      return event.targetEnemyId+' · '+verdict+' · Dados '+event.roll.effectiveRolls.join(', ')
    }
    case 'DAMAGE_APPLIED': return event.targetEnemyId+' · −'+event.amount+' · Vida restante '+event.remainingHealth
    case 'ENEMY_REMOVED': return event.enemyId+' eliminado · +'+event.rewardXp+' XP'
    case 'ATTACK_REJECTED': return event.reason
  }
}
