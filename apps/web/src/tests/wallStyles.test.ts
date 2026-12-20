import assert from 'node:assert/strict'
import { it } from 'node:test'
import { TILE_ARCHITECTURE } from '../visual/effects/tileArchitecture.ts'
import { roomStyles, styledWalls, WALL_STYLES } from '../visual/effects/wallStyles.ts'

it('distribui igualmente os quatro estilos entre salas e preserva todas as faces', () => {
  assert.deepEqual(WALL_STYLES, ['ardosia', 'calcario', 'musgo', 'basalto'])
  const tiles = Object.keys(TILE_ARCHITECTURE).map(face => ({ id: face, face }))
  const styles = roomStyles(tiles)
  assert.deepEqual(styles, roomStyles([...tiles].reverse()))
  const counts = WALL_STYLES.map(style => Object.values(styles).filter(s => s.material === style).length)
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

it('preserva o material nos arcos, varia tons e não repinta ao abrir portas', () => {
  const tiles = [{ id: 'a', face: '3R' }, { id: 'b', face: '6R' }]
  const links = [
    { from: 'a:nw', to: 'a:w', kind: 'open', passage: 'open' },
    { from: 'a:w', to: 'a:sw', kind: 'open', passage: 'open' },
    { from: 'a:sw', to: 'b:c', kind: 'open', passage: 'open' },
    { from: 'a:w', to: 'a:e', kind: 'door', passage: 'blocked', doorId: 'd1' },
  ] as const
  const result = roomStyles(tiles, links)
  const hall = ['a:0','a:1','a:2','b:0'].map(id => result[id])
  assert.equal(new Set(hall.map(s => s.material)).size, 1)
  assert.notEqual(result['a:3'].material, hall[0].material)
  assert.notEqual(hall[0].tone, hall[1].tone)
  assert.notEqual(hall[1].tone, hall[2].tone)
  assert.notEqual(hall[2].tone, hall[3].tone)
  assert.deepEqual(result, roomStyles(tiles, [...links.slice(0,3), { ...links[3], passage: 'open' as const }].reverse()))
})
