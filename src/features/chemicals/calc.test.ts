import { describe, expect, it } from 'vitest'
import { plan, runsFor } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'

const recipe = (outputPerRun: number, amounts: number[]): Recipe => ({
  id: 't', name: 'T', machine: 'M', outputPerRun, outputUnit: 'item', time: '', sources: [], unverified: false, notes: '',
  ingredients: amounts.map((amount, i) => ({ name: `ing${i}`, amount, unit: 'ml' })),
})

describe('runsFor', () => {
  it('rounds up to whole runs', () => {
    expect(runsFor(5, 1)).toBe(5)
    expect(runsFor(5, 2)).toBe(3)
    expect(runsFor(6, 2)).toBe(3)
  })
  it('is not fooled by float noise', () => {
    expect(runsFor(3, 0.3)).toBe(10) // 3 / 0.3 = 10.000000000000002
  })
  it('returns 0 for bad input', () => {
    for (const t of [0, -1, NaN]) expect(runsFor(t, 1)).toBe(0)
    expect(runsFor(5, 0)).toBe(0)
  })
})

describe('plan', () => {
  it('scales ingredients by runs, not by target', () => {
    const p = plan(recipe(4, [10, 1.5]), 5, {})
    expect(p.runs).toBe(2)
    expect(p.made).toBe(8)
    expect(p.rows.map((r) => r.needed)).toEqual([20, 3])
  })
  it('computes shortfall and never goes negative', () => {
    const p = plan(recipe(1, [2, 4]), 3, { ing0: 5, ing1: 20 })
    expect(p.rows.map((r) => r.short)).toEqual([1, 0])
  })
  it('treats missing, negative or NaN on-hand as 0', () => {
    const p = plan(recipe(1, [1, 1, 1]), 2, { ing1: -3, ing2: NaN })
    expect(p.rows.map((r) => r.short)).toEqual([2, 2, 2])
  })
  it('has no false shortfall from float error', () => {
    const p = plan(recipe(1, [0.1, 0.6]), 3, { ing0: 0.3, ing1: 1.8 })
    expect(p.rows.map((r) => r.needed)).toEqual([0.3, 1.8])
    expect(p.rows.map((r) => r.short)).toEqual([0, 0])
  })
  it('works on a seeded recipe', () => {
    const dream = SEED_RECIPES.find((r) => r.id === 'dream-dust')!
    expect(plan(dream, 10, { 'Dream Cap Extract': 12 }).rows[0]).toMatchObject({ needed: 20, short: 8 })
  })
})

describe('seed data', () => {
  it('every seeded recipe cites a source and has unique id', () => {
    for (const r of SEED_RECIPES) expect(r.sources.length).toBeGreaterThan(0)
    expect(new Set(SEED_RECIPES.map((r) => r.id)).size).toBe(SEED_RECIPES.length)
  })
})
