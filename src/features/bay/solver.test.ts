import { describe, expect, it } from 'vitest'
import { anneal, suggest } from './solver'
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

  it('values feeding a machine its power above topping up a cell', () => {
    const it1 = (uid: string, kind: BayItem['kind'], x: number, need?: number): BayItem => ({ uid, catalogId: uid, name: uid, w: 1, h: 1, x, y: 0, rot: 0, kind, ...(need ? { need } : {}) })
    const feedsCell = { items: [it1('cell', 'target', 0), it1('bloc', 'bloc', 1), it1('gap', 'other', 2), it1('machine', 'target', 3, 4)] }
    const feedsMachine = { items: [it1('cell', 'target', 0), it1('gap', 'other', 1), it1('bloc', 'bloc', 2), it1('machine', 'target', 3, 4)] }
    expect(scoreBay(feedsCell).kj).toBe(scoreBay(feedsMachine).kj)
    expect(scoreBay(feedsMachine).value).toBeGreaterThan(scoreBay(feedsCell).value)
    // the annealer's own score follows the same rule
    const r = anneal({ bay: { name: 't', w: 4, h: 1, ...feedsCell }, seed: 3, iterations: 20_000 })
    expect(r.value).toBe(scoreBay({ items: r.items }).value)
  })
  it('returns the layout unchanged when there is nothing to charge', () => {
    const bay: Bay = { name: 't', w: 3, h: 3, items: [] }
    expect(anneal({ bay, seed: 1, iterations: 1000 })).toEqual({ kj: 0, value: 0, items: [] })
  })
  it('suggests a PowerBloc when one more would charge something, and never an item removal that gains nothing', () => {
    const one = (uid: string, kind: BayItem['kind'], x: number, w: number, h: number): BayItem => ({ uid, catalogId: uid, name: uid, w, h, x, y: 0, rot: 0, kind })
    // in two rows a 2 x 2 bloc feeds at most four 1 x 2 cells (laid flat, two each side); a second bloc feeds the fifth and shares two
    const cells = ['a', 'b', 'c', 'd', 'e'].map((id, i) => one(id, 'target', 2 + 2 * i, 1, 2))
    const bay: Bay = { name: 't', w: 16, h: 2, items: [one('bloc', 'bloc', 0, 2, 2), ...cells, one('junk', 'other', 13, 1, 1)] }
    const r = suggest(bay, 1, 30_000)
    expect(r.base.kj).toBe(8)
    expect(r.list.map((x) => x.text)).toContain('Add a PowerBloc')
    expect(r.list.map((x) => x.text)).not.toContain('Take out junk')
    expect(r.list.every((x) => x.gainKj >= 4 || x.gainFed > 0)).toBe(true)
  })
})
