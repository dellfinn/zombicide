import type { PlayableMatchState } from "../../../../../packages/engine/scenarios";

/**
 * Retorna os `zoneId`s de cômodos fechados que ainda não foram revelados/iluminados
 * (não estão em `revealedZones`, nenhuma porta aberta ligada ao componente do prédio
 * e nenhum sobrevivente dentro dele). Zumbis pré-posicionados em interiores fechados
 * não dissipam a névoa enquanto todas as portas do prédio permanecerem fechadas.
 */
export function darkInteriorZones(match: PlayableMatchState): Set<string> {
  const { graph, entities } = match.navigation;
  const lit = new Set<string>(match.revealedZones ?? []);

  for (const { characterId } of match.participants) {
    const zone = entities[characterId]?.zoneId;
    if (zone) lit.add(zone);
  }

  const gated = new Set<string>();
  for (const zone of Object.values(graph.zones)) {
    if (zone.category === "building" || zone.category === "vault") {
      gated.add(zone.id);
    }
  }
  for (const door of Object.values(graph.doors)) {
    for (const id of door.zones) {
      const zone = graph.zones[id];
      if (zone?.category !== "building" && zone?.category !== "vault") continue;
      if (door.state === "open") lit.add(id);
      else gated.add(id);
    }
  }

  // Propaga iluminação entre zonas de prédio conectadas por passagens abertas (arcos internos)
  const queue = [...lit];
  while (queue.length > 0) {
    const current = queue.pop()!;
    if (!Object.hasOwn(graph.zones, current)) continue;
    const currentZone = graph.zones[current];
    if (currentZone.category !== "building" && currentZone.category !== "vault") {
      continue;
    }
    for (const conn of Object.values(graph.connections)) {
      if (conn.passage !== "open") continue;
      const next = conn.from === current ? conn.to : conn.to === current ? conn.from : null;
      if (next === null || next === "" || lit.has(next)) continue;
      const nextZone = graph.zones[next];
      if (nextZone?.category === "building" || nextZone?.category === "vault") {
        lit.add(next);
        queue.push(next);
      }
    }
  }

  return new Set([...gated].filter((id) => !lit.has(id)));
}

/**
 * Retorna os `tileId`s que ainda possuem ao menos um cômodo fechado sem luz.
 */
export function darkInteriors(match: PlayableMatchState): Set<string> {
  const { zones } = match.navigation.graph;
  const darkZones = darkInteriorZones(match);
  const tiles = new Set<string>();
  for (const zoneId of darkZones) {
    const tileId = zones[zoneId]?.tileId;
    if (tileId) tiles.add(tileId);
  }
  return tiles;
}
