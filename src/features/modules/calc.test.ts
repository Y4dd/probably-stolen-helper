import { describe, expect, it } from 'vitest'
import { bestFor, moduleById, moreNeeded, powerUse } from './calc'
import { MACHINES, MODULES, desequencerNeed } from './data'

const machine = (id: string) => MACHINES.find((m) => m.id === id)!

describe('power', () => {
  it('matches the gamertw efficiency table', () => {
    const eff = (n: number) => ({ p: 0, e: 16 * n, q: 0 })
    expect([1, 2, 3].map((n) => powerUse(machine('water-purifier'), eff(n)))).toEqual([4, 3, 3])
    expect([1, 2, 3].map((n) => powerUse(machine('mirage-projector'), eff(n)))).toEqual([14, 11, 9])
    expect([1, 2, 3].map((n) => powerUse(machine('agewell'), eff(n)))).toEqual([22, 20, 18])
  })
  it('never goes below 1 and rises with penalties', () => {
    expect(powerUse(machine('alarm-system'), { p: 0, e: 400, q: 0 })).toBe(1)
    expect(powerUse(machine('furnace'), { p: 0, e: -44, q: 0 })).toBe(11)
    expect(powerUse(machine('water-purifier'), { p: 0, e: -160, q: 0 })).toBe(10) // matches a real save
  })
})

describe('targets', () => {
  it('works out desequencer Performance from the keycard table', () => {
    expect(desequencerNeed(75, 2)).toBe(16)
    expect(desequencerNeed(150, 1)).toBe(355)
    expect(desequencerNeed(125, 3)).toBe(28)
    expect(desequencerNeed(75, 3)).toBe(0)
  })
  it('says how many modules close a gap, best first', () => {
    const pure = machine('moisture-farm').targets.find((t) => t.need === 150)!
    expect(moreNeeded({ p: 0, e: 0, q: 0 }, pure, moduleById('quality')!)).toBe(19)
    expect(moreNeeded({ p: 0, e: 0, q: 0 }, pure, moduleById('performance')!)).toBeNull()
    expect(bestFor({ p: 0, e: 0, q: 100 }, pure, MODULES.filter((m) => !m.id.startsWith('neural')))[0]).toMatchObject({ module: { id: 'refinement' }, count: 2 })
  })
})
