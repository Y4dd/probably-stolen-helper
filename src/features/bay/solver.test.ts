import { describe, expect, it } from 'vitest'
import { anneal, better, mulberry32, SEARCHES, suggest } from './solver'
import { canPlace, defaultStore, fedKj, scoreBay, type Bay, type BayItem } from './model'
import save2 from './save2.fixture.json'

const valid = (bay: Bay, items: BayItem[]) => {
  const placed: Bay = { ...bay, items: [] }
  for (const it of items) {
    expect(canPlace(placed, it)).toBeNull()
    placed.items.push(it)
  }
}

describe('bay solver', () => {
  it('improves the example layout from 44 kJ to at least 48 kJ, keeping every item valid', () => {
    const bay = defaultStore().bays[0]
    const { kj, items } = anneal({ bay, seed: 2, iterations: 300_000 })
    valid(bay, items)
    expect(items.map((i) => i.uid)).toEqual(bay.items.map((i) => i.uid))
    expect(items.map((i) => i.kind)).toEqual(bay.items.map((i) => i.kind))
    expect(scoreBay({ items }).kj).toBe(kj)
    expect(scoreBay(bay).kj).toBe(44)
    expect(kj).toBeGreaterThanOrEqual(48)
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
    expect(anneal({ bay, seed: 1, iterations: 1000 })).toEqual({ kj: 0, value: 0, items: [], moved: 0 })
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
  it('keeps its own running score equal to scoreBay for both goals, with and without the PSU', () => {
    const ex = defaultStore().bays[0]
    const rand = mulberry32(7)
    for (let k = 0; k < 8; k++) {
      // machines with random draws, so need caps come into play
      const bay = { ...ex, psu: k % 2 === 1, items: ex.items.map((it) => (it.kind === 'target' && rand() < 0.5 ? { ...it, need: 2 + Math.floor(rand() * 12) } : it)) }
      for (const goal of ['machines', 'kj'] as const) {
        const r = anneal({ bay, seed: k + 1, iterations: 40_000, goal })
        valid(bay, r.items)
        expect(r.value).toBe(scoreBay({ ...bay, items: r.items }, goal).value)
        expect(r.value).toBeGreaterThanOrEqual(scoreBay(bay, goal).value)
        expect(r.kj % (bay.psu ? 4 : 2)).toBe(0)
      }
    }
  })
  it('feeds every machine in a real bay (save_2, Dec 18 2026: 136 kJ, 63 of 67 fed as saved)', () => {
    const bay = save2 as Bay
    expect(scoreBay(bay).kj).toBe(136)
    expect(fedKj(bay)).toEqual({ fed: 63, need: 67 })
    // what the page runs: several searches, best wins
    const r = Array.from({ length: SEARCHES }, (_, k) => anneal({ bay, seed: 10 + k, iterations: 1_000_000 })).reduce(better)
    valid(bay, r.items)
    expect(fedKj({ ...bay, items: r.items })).toEqual({ fed: 67, need: 67 })
    expect(r.kj).toBeGreaterThanOrEqual(152)
  }, 30_000)
  it('leaves locked items where they are', () => {
    const bay = defaultStore().bays[0]
    bay.items = bay.items.map((it, i) => (i % 3 === 0 ? { ...it, locked: true } : it))
    const r = anneal({ bay, seed: 4, iterations: 100_000 })
    valid(bay, r.items)
    r.items.forEach((it, i) => { if (bay.items[i].locked) expect(it).toBe(bay.items[i]) })
  })
  it('moves only what it needs: an item that adds nothing stays home', () => {
    const one = (uid: string, kind: BayItem['kind'], x: number, y = 0): BayItem => ({ uid, catalogId: uid, name: uid, w: 1, h: 1, x, y, rot: 0, kind })
    // a bloc and a cell apart, plus junk that never matters
    const bay: Bay = { name: 't', w: 6, h: 3, items: [one('b', 'bloc', 0), one('c', 'target', 5), one('j1', 'other', 2, 2), one('j2', 'other', 4, 2)] }
    const r = anneal({ bay, seed: 1, iterations: 20_000 })
    expect(r.kj).toBe(2)
    expect(r.moved).toBeLessThanOrEqual(2)
    expect(r.items[2]).toBe(bay.items[2])
    expect(r.items[3]).toBe(bay.items[3])
  })
})
