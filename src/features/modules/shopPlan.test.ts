import { describe, expect, it } from 'vitest'
import type { Shop } from '../../lib/save/apply'
import { planShop } from './shopPlan'

// Made-up shop: two water purifiers (standard bays, full size) and a spare.
const q = (id: number, at?: [number, number][]) => ({ id, kind: 'quality', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] as [number, number][], count: 1, shape: 'normal' as const, traits: [], stats: { p: 0, e: 0, q: 8 }, ...(at && { at: [at] }) })
const shop: Shop = {
  machines: [
    { key: 'a', name: 'Purifier A', machineId: 'water-purifier', stage: 3, pieces: [q(1, [[0, 0], [1, 0], [0, 1], [1, 1]])] },
    { key: 'b', name: 'Purifier B', machineId: 'water-purifier', stage: 3, pieces: [q(1, [[0, 0], [1, 0], [0, 1], [1, 1]]), q(2, [[2, 0], [3, 0], [2, 1], [3, 1]])] },
  ],
  spares: [q(9)],
}

describe('planShop', () => {
  it('shares free modules out by taking turns', () => {
    const r = planShop(shop, { order: ['a', 'b'], mode: {}, goal: {} }, 10)
    expect(r.plans.map((pl) => pl.layout.total.q)).toEqual([16, 16])
  })
  it('gives everything to the others when a machine is emptied', () => {
    const r = planShop(shop, { order: ['a', 'b'], mode: { b: 'empty' }, goal: {} }, 10)
    expect(r.plans[0].layout.total.q).toBe(32)
    expect(r.plans[1].takeOut).toHaveLength(2)
  })
  it('leaves a kept machine alone and plans the rest around it', () => {
    const r = planShop(shop, { order: ['a', 'b'], mode: { b: 'keep' }, goal: {} }, 10)
    expect(r.plans[1].layout.total.q).toBe(16)
    expect(r.plans[0].layout.total.q).toBe(16) // its own plus the spare
  })
  it('gives the first pick to the machine ranked first', () => {
    const odd = { ...shop, spares: [] }
    const r = planShop(odd, { order: ['b', 'a'], mode: {}, goal: {} }, 10)
    expect(r.plans[0].machine.key).toBe('b')
    expect(r.plans.map((pl) => pl.layout.total.q)).toEqual([16, 8])
  })
  it('fills a machine set to max first, and one with a target only up to it', () => {
    const max = planShop(shop, { order: ['b', 'a'], mode: {}, goal: {}, amount: { a: 'max' } }, 10)
    expect(max.plans.find((pl) => pl.machine.key === 'a')!.layout.total.q).toBe(32)
    const upTo = planShop(shop, { order: ['a', 'b'], mode: {}, goal: {}, amount: { a: 20 } }, 10)
    expect(upTo.plans.map((pl) => pl.layout.total.q)).toEqual([24, 8])
  })
  it('only takes modules that raise the stat when filling up to a level', () => {
    const perf = { id: 5, kind: 'performance', cells: [[0, 0], [1, 0]] as [number, number][], count: 1, shape: 'normal' as const, traits: [], stats: { p: 10, e: 0, q: 0 } }
    const mixed: Shop = { machines: shop.machines, spares: [perf] }
    const r = planShop(mixed, { order: ['b', 'a'], mode: {}, goal: { b: 'p' }, amount: { a: 999 } }, 10)
    const b = r.plans.find((pl) => pl.machine.key === 'b')!
    expect(b.layout.total.p).toBe(10) // the Performance spare went to b, not to a's unreachable Quality target
  })
})
