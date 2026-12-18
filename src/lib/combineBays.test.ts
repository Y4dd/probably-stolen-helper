import { describe, expect, it } from 'vitest'
import { combineBays } from './combineBays'
import { bayPower } from './bayPower'
import type { Bay, BayItem } from '../features/bay/model'

const item = (uid: string, kind: BayItem['kind'], x: number, w: number, need?: number): BayItem =>
  ({ uid, catalogId: uid, name: uid, w, h: 2, x, y: 0, rot: 0, kind, ...(need ? { need } : {}) })

describe('combineBays', () => {
  it('keeps one bay as it is', () => {
    const b: Bay = { name: 'A', w: 4, h: 2, items: [] }
    expect(combineBays([b])).toBe(b)
    expect(combineBays([])).toBeNull()
  })
  it('lays bays side by side so a bloc never charges across bays', () => {
    // bloc at the right edge of A, machine at the left edge of B: they would touch without the gap
    const a: Bay = { name: 'A', w: 2, h: 2, items: [item('bloc', 'bloc', 0, 2)] }
    const b: Bay = { name: 'B', w: 3, h: 4, items: [item('m', 'target', 0, 3, 6)] }
    const all = combineBays([a, b])!
    expect(all).toMatchObject({ name: 'A + B', w: 6, h: 4 })
    expect(all.items.map((i) => i.x)).toEqual([0, 3])
    expect(bayPower(all)).toMatchObject({ need: 6, fed: 0 })
    expect(combineBays([a, { ...b, psu: true }])!.psu).toBe(true)
  })
})
