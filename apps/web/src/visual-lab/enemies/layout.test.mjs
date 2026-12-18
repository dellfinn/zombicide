import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formation } from './layout.ts'

for (const count of [0, 1, 10, 65, 100, 3, 0, 3]) {
  test('Formação em 3 × 2 para '+count+' inimigos', () => {
    const { scale, offsets } = formation(count)
    assert.equal(offsets.length, count)
    for (const [i, [x,z]] of offsets.entries()){
      assert.ok(Math.abs(x)+scale/2 <= 1.50001)
      assert.ok(Math.abs(z)+scale/2 <= 1.00001)
      for (const [a,b] of offsets.slice(0,i)) assert.ok(Math.hypot(x-a,z-b) >= scale-1e-6)
    }
  })
}
