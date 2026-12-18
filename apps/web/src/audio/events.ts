import type {MissionStatus} from '../../../../packages/engine/missions/types'

type EnemyCue = 'walker' | 'runner' | 'fatty' | 'abomination' | 'necromancer'
export type Cue = EnemyCue | 'move' | 'door' | 'search' | 'melee' | 'ranged' | 'magic' | 'damage' | 'xp' | 'level' | 'turn' | 'objective'
export type AudioEvent =
  | {type:'move' | 'door' | 'search' | 'turn' | 'objective'}
  | {type:'horde', enemies:readonly string[]}
  | {type:'attack', weapon:'melee' | 'ranged' | 'magic', damage:number, defeated:boolean, enemy:string, xp:number, levelUp:boolean}

function enemyCue(type:string): EnemyCue | undefined {
  switch (type) {
    case 'walker': case 'runner': case 'fatty': case 'abomination': case 'necromancer': return type
  }
}

export function cuesForEvent(event:AudioEvent): Cue[] {
  if (event.type === 'horde') {
    return [...new Set(event.enemies.map(enemyCue).filter((cue): cue is EnemyCue => cue !== undefined))]
  }
  if (event.type === 'attack') {
    const cues:Cue[] = [event.weapon]
    if (event.damage > 0) cues.push('damage')
    const enemy = enemyCue(event.enemy)
    if (event.defeated && enemy) cues.push(enemy)
    if (event.xp > 0) cues.push('xp')
    if (event.levelUp) cues.push('level')
    return cues
  }
  return [event.type]
}

export type Music = 'exploration' | 'tension' | 'critical' | 'victory' | 'defeat'
export function selectMusic(status:MissionStatus, enemies:number, critical:boolean): Music {
  if (status === 'victory') return 'victory'
  if (status === 'defeat') return 'defeat'
  if (critical) return 'critical'
  return enemies > 0 ? 'tension' : 'exploration'
}
