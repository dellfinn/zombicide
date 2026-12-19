import type { PlayableMatchState } from '../../../../../packages/engine/scenarios'

// The current graph groups the interiors behind the doors of a tile into
// a single building zone. Never cover the street half of a door connection.
export function darkInteriors(match: PlayableMatchState): Set<string> {
  const {graph, entities} = match.navigation
  const lit = new Set(match.enemies.filter(e => e.health > 0).map(e => e.zoneId))
  for (const {characterId} of match.participants) {
    const zone = entities[characterId]?.zoneId
    if (zone) lit.add(zone)
  }
  const gated = new Set<string>()
  for (const door of Object.values(graph.doors)) {
    for (const id of door.zones) {
      const zone = graph.zones[id]
      if (zone?.category !== 'building' && zone?.category !== 'vault') continue
      if (door.state === 'open') lit.add(id)
      else gated.add(id)
    }
  }
  return new Set([...gated].filter(id => !lit.has(id)).map(id => graph.zones[id].tileId))
}
