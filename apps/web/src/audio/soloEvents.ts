import {DEFAULT_ITEM_DEFINITIONS, type PlayableMatchState} from '../../../../packages/engine/scenarios'
import type {SoloCommand, SoloCommandResult} from '../../../../packages/engine/singleplayer'
import type {AudioEvent} from './events'

export function audioForSoloResult(before:PlayableMatchState, command:SoloCommand, result:SoloCommandResult):AudioEvent[] {
  if (!result.ok) return []
  const events:AudioEvent[] = []
  if (command.type === 'move') events.push({type:'move'})
  if (command.type === 'open_door') events.push({type:'door'})
  if (command.type === 'search') events.push({type:'search'})
  if (command.type === 'end_turn') events.push({type:'turn'})
  if (command.type === 'attack' && result.combat) {
    const combat = result.combat
    const weapon = DEFAULT_ITEM_DEFINITIONS[combat.weaponId]
    const enemy = before.enemies.find(item => item.id === combat.targetEnemyId)
    if (weapon && enemy) {
      events.push({
        type:'attack',
        weapon:weapon.category === 'spell' ? 'magic' : Number(weapon.metadata?.rangeMax ?? 0) > 0 ? 'ranged' : 'melee',
        damage:combat.totalDamage,
        defeated:combat.enemyDefeated,
        enemy:enemy.typeId,
        xp:combat.xpGained,
        levelUp:before.characters[combat.attackerId]?.dangerLevel !== result.state.match.characters[combat.attackerId]?.dangerLevel,
      })
    }
  }
  const round = result.roundResolution
  if (round) {
    if (round.activatedEnemyCount > 0) events.push({type:'horde', enemies:before.enemies.filter(enemy => enemy.health > 0).map(enemy => enemy.typeId)})
    if (round.spawnedEnemies.length > 0) events.push({type:'horde', enemies:round.spawnedEnemies.map(enemy => enemy.typeId)})
  }
  return events
}
