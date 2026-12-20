import type { Connection } from '../../../../../packages/engine/navigation/types.ts'
import type { TileArchitectureSpec, TileLocalZoneId, WallSegmentUV } from './tileArchitecture'

export const WALL_STYLES = ['ardosia', 'calcario', 'musgo', 'basalto'] as const
type Style = typeof WALL_STYLES[number]

// Contornos da arte em tileArchitecture, antes da rotação. Um salão pode ocupar várias zonas.
const rooms: Record<string, TileLocalZoneId[][]> = {
  '1R': [['w','sw'], ['ne'], ['e']],
  '1V': [['n','ne','c','e','s','se']],
  '2R': [['w'], ['sw'], ['ne'], ['e']],
  '2V': [['nw'], ['w'], ['sw','s'], ['se','e','ne']],
  '3R': [['nw'], ['w'], ['sw'], ['ne','e'], ['se']],
  '3V': [['nw','w'], ['e'], ['se']],
  '4R': [['nw'], ['w','sw'], ['ne','e'], ['se']],
  '4V': [['nw'], ['ne'], ['sw'], ['se']],
  '5R': [['nw','n'], ['ne'], ['sw'], ['se']],
  '5V': [['nw'], ['ne'], ['w','c','e'], ['sw'], ['se']],
  '6R': [['c']],
  '6V': [['n','ne'], ['sw'], ['s']],
  '7R': [['nw','n','w'], ['ne'], ['sw'], ['se']],
  '7V': [['nw'], ['ne'], ['sw'], ['se']],
  '8R': [['nw','n','ne'], ['sw'], ['se']],
  '8V': [['nw'], ['n'], ['ne'], ['w','c'], ['sw','s'], ['se']],
  '9R': [['nw','n'], ['ne'], ['w','sw'], ['se']],
  '9V': [['n','ne'], ['s','se']],
}

type Passage = Pick<Connection, 'from' | 'to' | 'kind' | 'passage' | 'doorId'>
interface Finish { material: Style; tone: number }

export function roomStyles(
  tiles: readonly { id: string; face: string }[],
  connections: readonly Passage[] = [],
) {
  const byZone = new Map<string, string>()
  const neighbors = new Map<string, Set<string>>()
  for (const tile of [...tiles].sort((a, b) => a.id.localeCompare(b.id, 'en'))) {
    rooms[tile.face]?.forEach((cells, index) => {
      const room = `${tile.id}:${index}`
      neighbors.set(room, new Set())
      for (const cell of cells) byZone.set(`${tile.id}:${cell}`, room)
    })
  }

  // Somente passagens permanentes entre interiores unificam a alvenaria.
  for (const edge of connections) {
    if (edge.kind !== 'open' || edge.passage !== 'open' || edge.doorId) continue
    const a = byZone.get(edge.from)
    const b = byZone.get(edge.to)
    if (!a || !b || a === b) continue
    neighbors.get(a)!.add(b)
    neighbors.get(b)!.add(a)
  }

  const result: Record<string, Finish> = {}
  let group = 0
  for (const start of neighbors.keys()) {
    if (result[start]) continue
    const material = WALL_STYLES[group++ % WALL_STYLES.length]
    const pending = [start]
    while (pending.length) {
      const id = pending.pop()!
      if (result[id]) continue
      const adjacent = [...neighbors.get(id)!].sort()
      const used = new Set(adjacent.map(other => result[other]?.tone))
      const tone = [1, .83, 1.16, .92, 1.08].find(value => !used.has(value)) ?? 1
      result[id] = { material, tone }
      pending.push(...adjacent.filter(other => !result[other]))
    }
  }
  return result
}

interface Segment extends WallSegmentUV { rooms: number[] }

// Consulta os dois lados da parede. Divisórias têm duas faces, cada uma voltada para sua sala.
export function styledWalls(spec: TileArchitectureSpec): Segment[] {
  const cells = rooms[spec.face].flatMap((ids, room) => ids.map(id => ({ room, ...spec.zoneRegions[id] })))
  function owner(u: number, v: number, nearest = false) {
    let best = nearest ? Infinity : 1e-6
    let result = -1
    for (const cell of cells) {
      const distance = Math.hypot(Math.max(0, cell.u0-u, u-cell.u1), Math.max(0, cell.v0-v, v-cell.v1))
      if (distance < best) {
        best = distance
        result = cell.room
      }
    }
    return result
  }
  const { u1, u2, v1, v2 } = spec.split
  const output: Segment[] = []
  for (const w of spec.walls) {
    const du = w.u1 - w.u0, dv = w.v1 - w.v0
    const length = Math.hypot(du, dv)
    const cuts = [0, 1]
    // Somente trechos retos longos atravessam cômodos. Preserve chanfros e curvas.
    if (length > .33 && (du === 0 || dv === 0)) {
      const grid = du === 0 ? [v1,v2].map(v => (v-w.v0)/dv) : [u1,u2].map(u => (u-w.u0)/du)
      cuts.push(...grid.filter(t => t > .05 && t < .95))
      cuts.sort((a,b) => a-b)
    }
    let previous: Segment | undefined
    for (let i=1; i<cuts.length; i++) {
      const a = cuts[i-1], b = cuts[i]
      const u = w.u0 + du*(a+b)/2, v = w.v0 + dv*(a+b)/2
      const sides = [-.055,.055].map(d => owner(u-d*dv/length, v+d*du/length))
      const ids = [...new Set(sides.filter(id => id >= 0))]
      if (!ids.length) ids.push(owner(u,v,true))
      const merge = previous && previous.rooms.join() === ids.join()
      const segment: Segment = {
        u0: merge ? previous!.u0 : w.u0+du*a, v0: merge ? previous!.v0 : w.v0+dv*a,
        u1: w.u0+du*b, v1: w.v0+dv*b, rooms: ids,
      }
      if (merge) output.pop()
      output.push(segment)
      previous = segment
    }
  }
  return output
}
