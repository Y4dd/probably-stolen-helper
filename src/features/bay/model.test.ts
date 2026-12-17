import { describe, expect, it } from 'vitest'
import { CUR, OPT } from './layouts'
import {
  canPlace, CATALOG, cellsOf, defaultStore, dims, firstFree, fromLayout, normalizeStore, scoreBay,
  type Bay, type BayItem,
} from './model'

const mk = (p: Partial<BayItem>): BayItem =>
  ({ uid: Math.random().toString(), catalogId: 'x', name: 'x', w: 1, h: 1, x: 0, y: 0, rot: 0, kind: 'other', ...p })
const sorted = (c: [number, number][]) => c.map(([x, y]) => `${x},${y}`).sort()

describe('bay model', () => {
  it('scores the old in-game layout at 44 kJ and the best known at 52 kJ', () => {
    expect(scoreBay({ items: fromLayout(CUR) }).kj).toBe(44)
    expect(scoreBay({ items: fromLayout(OPT) }).kj).toBe(52)
  })

  it('rotates footprints: odd turns swap width and height', () => {
    const it = mk({ w: 3, h: 1, x: 5, y: 5, rot: 1 })
    expect(dims(it)).toEqual({ w: 1, h: 3 })
    expect(sorted(cellsOf(it))).toEqual(sorted([[5, 5], [5, 6], [5, 7]]))
    expect(dims({ ...it, rot: 2 })).toEqual({ w: 3, h: 1 })
  })

  it('rotates an L-shaped mask clockwise inside its rotated box', () => {
    // X.
    // XX   (2 wide, 2 tall, missing top-right)
    const L = mk({ w: 2, h: 2, cells: [[0, 0], [0, 1], [1, 1]] })
    expect(sorted(cellsOf(L))).toEqual(sorted([[0, 0], [0, 1], [1, 1]]))
    expect(sorted(cellsOf({ ...L, rot: 1 }))).toEqual(sorted([[0, 0], [1, 0], [0, 1]])) // XX / X.
    expect(sorted(cellsOf({ ...L, rot: 2 }))).toEqual(sorted([[0, 0], [1, 0], [1, 1]])) // XX / .X
    expect(sorted(cellsOf({ ...L, rot: 3 }))).toEqual(sorted([[1, 0], [0, 1], [1, 1]])) // .X / XX
    const pink = CATALOG.find((c) => c.catalogId === 'my-pink-unit')!
    expect(cellsOf({ ...mk(pink), rot: 1 })).toHaveLength(9)
  })

  it('refuses overlaps and out-of-bounds placements, but lets an L-shape nest in its notch', () => {
    const a = mk({ uid: 'a', w: 2, h: 2 })
    const bay: Bay = { name: 'b', w: 4, h: 3, items: [a] }
    expect(canPlace(bay, mk({ x: 1, y: 1 }))).toEqual({ reason: 'overlap', with: a })
    expect(canPlace(bay, mk({ x: 2, y: 0, w: 2, h: 1 }))).toBeNull()
    expect(canPlace(bay, mk({ x: 3, y: 0, w: 2, h: 1 }))).toEqual({ reason: 'out' })
    expect(canPlace(bay, mk({ x: 3, y: 0, w: 2, h: 1, rot: 1 }))).toBeNull()
    expect(canPlace(bay, { ...a, x: 1 })).toBeNull() // moving itself is fine
    const L: Bay = { name: 'L', w: 2, h: 2, items: [mk({ w: 2, h: 2, cells: [[0, 0], [0, 1], [1, 1]] })] }
    expect(canPlace(L, mk({ x: 1, y: 0 }))).toBeNull()
  })

  it('scores on a non-11x14 grid: side contact only, once per bloc, blocs stack', () => {
    // 6 x 2 grid: bloc A at x0-1, target at x2 (1x2, touches A on two cells -> counts once),
    // bloc B at x3-4 also touches the target -> 2 pairs. A diagonal-only cell at x5? none.
    const t = mk({ uid: 't', x: 2, w: 1, h: 2, kind: 'target' })
    const bay: Bay = {
      name: 'g', w: 6, h: 2,
      items: [mk({ uid: 'A', w: 2, h: 2, kind: 'bloc' }), t, mk({ uid: 'B', x: 3, w: 2, h: 2, kind: 'bloc' })],
    }
    const s = scoreBay(bay)
    expect(s.kj).toBe(4)
    expect(s.charged.get('t')).toBe(2)
    // corner-only contact doesn't count
    const corner: Bay = { name: 'c', w: 3, h: 3, items: [mk({ w: 2, h: 2, kind: 'bloc' }), mk({ x: 2, y: 2, kind: 'target' })] }
    expect(scoreBay(corner).kj).toBe(0)
  })

  it('finds the first free spot, trying a turn when needed', () => {
    const bay: Bay = { name: 'b', w: 2, h: 3, items: [mk({ w: 2, h: 2 })] }
    const p = firstFree(bay, mk({ w: 1, h: 2 }))
    expect(p && [p.x, p.y, p.rot]).toEqual([0, 2, 1]) // only fits lying down in the last row
    expect(firstFree({ ...bay, h: 2 }, mk({}))).toBeNull()
    const q = firstFree({ ...bay, h: 4 }, mk({ w: 1, h: 2 }))
    expect(q && [q.x, q.y]).toEqual([0, 2])
  })

  it('reads stored data defensively', () => {
    expect(normalizeStore(null).bays[0].items).toHaveLength(29)
    expect(normalizeStore('garbage').bays[0].w).toBe(11)
    const good = mk({ uid: 'k', w: 2, h: 1 })
    const s = normalizeStore({
      bays: [{ name: 'x', w: 3, h: 2, items: [good, { ...good, uid: 'z' }, mk({ x: 5 }), { nope: 1 }, mk({ y: 1, w: 3 })] }],
      active: 7,
    })
    expect(s.active).toBe(0)
    expect(s.bays[0].items.map((i) => i.uid)).toEqual(['k', s.bays[0].items[1].uid])
    expect(s.bays[0].items).toHaveLength(2)
  })

  it('counts spare cylinders when the old wave-1 setting was on', () => {
    expect(scoreBay(defaultStore(true).bays[0]).kj).toBeGreaterThanOrEqual(42)
    expect(defaultStore(true).bays[0].items.filter((i) => i.catalogId === 'my-spare').every((i) => i.kind === 'target')).toBe(true)
  })
})
