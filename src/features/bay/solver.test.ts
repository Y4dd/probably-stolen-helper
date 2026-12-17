import { describe, expect, it } from 'vitest'
import { anneal } from './solver'
import { canPlace, defaultStore, scoreBay, type Bay, type BayItem } from './model'

const valid = (bay: Bay, items: BayItem[]) => {
  const placed: Bay = { ...bay, items: [] }
  for (const it of items) {
    expect(canPlace(placed, it)).toBeNull()
    placed.items.push(it)
  }
}

describe('bay solver', () => {
  it('improves the in-game layout from 42 kJ to at least 46 kJ, keeping every item valid', () => {
    const bay = defaultStore().bays[0]
    const { kj, items } = anneal({ bay, seed: 2, iterations: 300_000 })
    valid(bay, items)
    expect(items.map((i) => i.uid)).toEqual(bay.items.map((i) => i.uid))
    expect(items.map((i) => i.kind)).toEqual(bay.items.map((i) => i.kind))
    expect(scoreBay({ items }).kj).toBe(kj)
    expect(kj).toBeGreaterThanOrEqual(46)
  }, 30_000)

  it('works on a small grid and finds the best spot for two cells around one bloc', () => {
    const mk = (uid: string, w: number, h: number, x: number, y: number, kind: BayItem['kind']): BayItem =>
      ({ uid, catalogId: uid, name: uid, w, h, x, y, rot: 0, kind })
    // 4 x 3: bloc in a corner, two 1x2 cells far away. Best = both cells touch the bloc = 4 kJ.
    const bay: Bay = { name: 't', w: 4, h: 3, items: [mk('b', 2, 2, 0, 0, 'bloc'), mk('c1', 1, 2, 3, 0, 'target'), mk('c2', 2, 1, 2, 2, 'other')] }
    bay.items[2].kind = 'target'
    expect(scoreBay(bay).kj).toBe(0)
    const { kj, items } = anneal({ bay, seed: 1, iterations: 20_000 })
    valid(bay, items)
    expect(kj).toBe(4)
  })

  it('returns the layout unchanged when there is nothing to charge', () => {
    const bay: Bay = { name: 't', w: 3, h: 3, items: [] }
    expect(anneal({ bay, seed: 1, iterations: 1000 })).toEqual({ kj: 0, items: [] })
  })
})
