import { describe, expect, it } from 'vitest'
import { categoryOf, GROUP_WEIGHT, joinBays, splitSummary } from './acrossBays'
import { anneal, better, groupCost, SEARCHES } from './solver'
import { canPlace, fedKj, normalizeStore, scoreBay, type Bay, type BayItem } from './model'
import twoBays from './save2-two-bays.fixture.json'

const one = (uid: string, kind: BayItem['kind'], x: number, y = 0, need?: number): BayItem =>
  ({ uid, catalogId: uid, name: uid, w: 1, h: 1, x, y, rot: 0, kind, ...(need ? { need } : {}) })

describe('joinBays', () => {
  it('walls off the gap and a shorter bay, and splits back exactly', () => {
    const a: Bay = { name: 'A', w: 2, h: 3, items: [one('b', 'bloc', 1)] }
    const b: Bay = { name: 'B', w: 2, h: 1, items: [one('m', 'target', 0, 0, 2)] }
    const j = joinBays([a, b])
    expect(j.bay).toMatchObject({ w: 5, h: 3 })
    // a bloc at A's right edge and a machine at B's left edge would touch without the wall column
    expect(scoreBay(j.bay).kj).toBe(0)
    const walls = j.bay.items.filter((i) => i.locked).map((i) => `${i.x},${i.y}`).sort()
    expect(walls).toEqual(['2,0', '2,1', '2,2', '3,1', '3,2', '4,1', '4,2'])
    expect(j.split(j.bay.items)).toEqual([a, b])
  })
  it('lets auto-arrange move parts between bays, and says which ones', () => {
    // all power in A, the machine alone in B
    const a: Bay = { name: 'A', w: 3, h: 1, items: [one('b', 'bloc', 0)] }
    const b: Bay = { name: 'B', w: 3, h: 1, items: [one('m', 'target', 2, 0, 2)] }
    const j = joinBays([a, b])
    const r = anneal({ bay: j.bay, seed: 1, iterations: 20_000 })
    expect(r.kj).toBe(2)
    const out = j.split(r.items)
    expect(out.flatMap((x) => x.items).map((i) => i.uid).sort()).toEqual(['b', 'm'])
    expect(j.changed(r.items).length).toBe(1)
  })
  it('arranges the two bays of a real save together (save_2, Dec 18 2026: 63 of 91 kJ to machines with the PSU)', () => {
    const bays = twoBays as unknown as Bay[]
    const j = joinBays(bays)
    expect(fedKj(j.bay)).toEqual({ fed: 63, need: 91 })
    const r = Array.from({ length: SEARCHES }, (_, k) => anneal({ bay: j.bay, seed: 20 + k, iterations: 1_000_000 })).reduce(better)
    const out = j.split(r.items)
    // nothing is lost, nothing sits in a wall, and each bay is a valid layout the app keeps whole
    expect(out.flatMap((b) => b.items).length).toBe(bays.flatMap((b) => b.items).length)
    for (const b of out) {
      const placed: Bay = { ...b, items: [] }
      for (const it of b.items) { expect(canPlace(placed, it)).toBeNull(); placed.items.push(it) }
      expect(normalizeStore({ bays: [b], active: 0 }).bays[0].items.length).toBe(b.items.length)
    }
    // no worse than arranging each bay on its own
    const alone = bays.map((b) => anneal({ bay: b, seed: 5, iterations: 300_000 }).value).reduce((s, v) => s + v, 0)
    expect(r.value).toBeGreaterThanOrEqual(alone)
    expect(fedKj({ ...j.bay, items: r.items }).fed).toBeGreaterThanOrEqual(85) // 90 of 91 seen
  }, 60_000)
  it('names categories the way the user confirmed them', () => {
    expect(categoryOf('Evaporator')).toBe(categoryOf('Blender'))
    expect(categoryOf('Old Hydroponic System')).toBe(categoryOf('DNA Manipulator'))
    expect(categoryOf('Water Purifier 2')).toBe(categoryOf('Fridge'))
    expect(categoryOf('PowerBloc')).toBe(-1)
  })
  it('keeps a category in one bay when asked, on the real save, for at most a few kJ to machines', () => {
    const bays = twoBays as unknown as Bay[]
    const j = joinBays(bays)
    const g = j.groups(GROUP_WEIGHT)
    expect(groupCost(j.bay.items, g)).toBe(1) // the Evaporator sits with the plants
    const r = Array.from({ length: SEARCHES }, (_, k) => anneal({ bay: j.bay, seed: 40 + k, iterations: 1_000_000, groups: g })).reduce(better)
    expect(groupCost(r.items, g)).toBe(0)
    expect(splitSummary(j.split(r.items)).split).toEqual([])
    expect(r.value).toBe(scoreBay({ ...j.bay, items: r.items }).value)
    expect(fedKj({ ...j.bay, items: r.items }).fed).toBeGreaterThanOrEqual(80) // 83 to 87 seen, against 84 to 90 without
  }, 60_000)
  it('tracks the grouping cost incrementally, matching a full rescore', () => {
    const j = joinBays(twoBays as unknown as Bay[])
    let n = 0
    anneal({ bay: j.bay, seed: 7, iterations: 300_000, groups: j.groups(GROUP_WEIGHT), progressEvery: 1_000, onProgress: (_, v, best) => { expect(best().value).toBe(v); n++ } })
    expect(n).toBeGreaterThan(10)
  })
})
