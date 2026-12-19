import type { PlayableMatchState } from '../../../../../packages/engine/scenarios'

/**
 * Retorna os `tileId`s que ainda possuem cômodos fechados sem luz (nenhuma porta aberta
 * ligada ao componente do cômodo e nenhuma miniatura viva dentro dele).
 */
export function darkInteriors(match: PlayableMatchState): Set<string> {
  const { graph, entities } = match.navigation
  const lit = new Set(match.enemies.filter(e => e.health > 0).map(e => e.zoneId))
  for (const { characterId } of match.participants) {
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

  // Propaga iluminação entre zonas de prédio conectadas por passagens abertas (arcos internos)
  const queue = [...lit]
  while (queue.length > 0) {
    const current = queue.pop()!
    const currentZone = graph.zones[current]
    if (!currentZone || (currentZone.category !== 'building' && currentZone.category !== 'vault')) {
      continue
    }
    for (const conn of Object.values(graph.connections)) {
      if (conn.passage !== 'open') continue
      const next = conn.from === current ? conn.to : conn.to === current ? conn.from : null
      if (!next || lit.has(next)) continue
      const nextZone = graph.zones[next]
      if (nextZone?.category === 'building' || nextZone?.category === 'vault') {
        lit.add(next)
        queue.push(next)
      }
    }
  }

  return new Set([...gated].filter(id => !lit.has(id)).map(id => graph.zones[id].tileId))
}
