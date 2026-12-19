import assert from 'node:assert/strict'
import { it } from 'node:test'
import { TILE_ARCHITECTURE } from '../visual/effects/tileArchitecture.ts'
import { roomStyles, styledWalls, WALL_STYLES } from '../visual/effects/wallStyles.ts'

it('distribui igualmente os quatro estilos entre salas e preserva todas as faces', () => {
  const tiles = Object.keys(TILE_ARCHITECTURE).map(face => ({ id: face, face }))
  const styles = roomStyles(tiles)
  assert.deepEqual(styles, roomStyles([...tiles].reverse()))
  const counts = WALL_STYLES.map(style => Object.values(styles).filter(s => s === style).length)
  assert.ok(Math.min(...counts) > 0 && Math.max(...counts) - Math.min(...counts) <= 1)
  for (const { face } of tiles) {
    const layout = TILE_ARCHITECTURE[face]
    const segments = styledWalls(layout)
    const rooms = new Set(segments.flatMap(s => s.rooms))
    assert.deepEqual([...rooms].sort(), Object.keys(styles).filter(k => k.startsWith(face + ':')).map(k => Number(k.split(':')[1])).sort(), face)
    const length = (walls: typeof layout.walls) => walls.reduce((n, w) => n + Math.hypot(w.u1-w.u0, w.v1-w.v0), 0)
    assert.ok(Math.abs(length(segments) - length(layout.walls)) < 1e-8, face)
  }
  assert.equal(new Set(styledWalls(TILE_ARCHITECTURE['1V']).flatMap(w => w.rooms)).size, 1)
  assert.equal(new Set(styledWalls(TILE_ARCHITECTURE['4V']).flatMap(w => w.rooms)).size, 4)
  assert.ok(styledWalls(TILE_ARCHITECTURE['2R']).some(s => s.rooms.length === 2))
})
