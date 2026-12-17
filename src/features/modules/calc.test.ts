import { describe, expect, it } from 'vitest'
import { bestFor, moduleById, moreNeeded, powerUse, slotStats, totals, type Slot } from './calc'
import { MACHINES, MODULES, desequencerNeed } from './data'

const slot = (module: string, extra: Partial<Slot> = {}): Slot => ({ id: 1, module, count: 1, shape: 'normal', traits: [], nodes: 0, ...extra })
const machine = (id: string) => MACHINES.find((m) => m.id === id)!

describe('module stats', () => {
  it('adds plain modules', () => {
    expect(totals([slot('refinement', { count: 2 })])).toEqual({ p: -16, e: -30, q: 50 })
  })
  it('applies shape before traits and truncates', () => {
    expect(slotStats(slot('performance', { shape: 'weak' }))).toEqual({ p: 12, e: 0, q: 0 })
    expect(slotStats(slot('overclock', { shape: 'strong' }))).toEqual({ p: 45, e: -55, q: 0 })
    expect(slotStats(slot('quality', { traits: ['premium'] }))).toEqual({ p: 0, e: 0, q: 9 })
  })
  it('counts receiver nodes and mounts as a share of base stats', () => {
    // guide example: base Q25 with two touching nodes gives Q30
    expect(slotStats(slot('refinement', { traits: ['receiver'], nodes: 2 })).q).toBe(30)
    expect(slotStats(slot('performance', { traits: ['top-mount'] })).p).toBe(19)
  })
  it('counts learning algorithm fully trained: positives doubled, penalties gone', () => {
    expect(slotStats(slot('eco', { traits: ['learning'] }))).toEqual({ p: 0, e: 64, q: 0 })
  })
})

describe('power', () => {
  it('matches the gamertw efficiency table', () => {
    const eff = (n: number) => ({ p: 0, e: 16 * n, q: 0 })
    expect([1, 2, 3].map((n) => powerUse(machine('water-purifier'), eff(n)))).toEqual([4, 3, 3])
    expect([1, 2, 3].map((n) => powerUse(machine('mirage-projector'), eff(n)))).toEqual([14, 11, 9])
    expect([1, 2, 3].map((n) => powerUse(machine('agewell'), eff(n)))).toEqual([22, 20, 18])
  })
  it('never goes below 1 and rises with penalties', () => {
    expect(powerUse(machine('alarm-system'), { p: 0, e: 400, q: 0 })).toBe(1)
    expect(powerUse(machine('furnace'), { p: 0, e: -44, q: 0 })).toBe(12)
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
