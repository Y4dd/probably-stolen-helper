import { describe, expect, it } from 'vitest'
import { anneal, H, scoreLayout, W } from './solver'
import { CUR, OPT } from './layouts'

describe('bay solver', () => {
  it('scores the current layout at 42 kJ and the best known at 52 kJ', () => {
    expect(scoreLayout(CUR)).toBe(42)
    expect(scoreLayout(OPT)).toBe(52)
  })

  it('finds a valid layout of at least 46 kJ with a fixed seed', () => {
    const { kj, layout } = anneal({ seed: 2, iterations: 1_000_000 })
    const used = new Set<number>()
    for (const it of layout)
      for (const [x, y] of it.cells) {
        expect(x >= 0 && x < W && y >= 0 && y < H).toBe(true)
        expect(used.has(x + W * y)).toBe(false)
        used.add(x + W * y)
      }
    expect(layout).toHaveLength(29)
    expect(scoreLayout(layout)).toBe(kj)
    expect(kj).toBeGreaterThanOrEqual(46)
  }, 30_000)
})
