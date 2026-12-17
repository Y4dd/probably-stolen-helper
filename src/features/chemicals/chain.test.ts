import { describe, expect, it } from 'vitest'
import { chainFor, chainPlan } from './chain'

describe('chainFor', () => {
  it('matches by name, any case', () => {
    expect(chainFor(' Dream Cap Extract')?.mush).toBe('Dream Cap Mush')
    expect(chainFor('Caffeine')).toBeUndefined()
  })
})

describe('chainPlan', () => {
  const c = chainFor('Dream Cap Extract')!
  it('gives a mush range from the yield range, and alcohol at 5x', () => {
    const p = chainPlan(c, 2)
    expect(p.mush[0]).toBeCloseTo(4)
    expect(p.mush[1]).toBeCloseTo(5.263, 2)
    expect(p.alcohol[0]).toBeCloseTo(20)
    expect(p.alcohol[1]).toBeCloseTo(26.32, 1)
  })
  it('is zero for nothing needed', () => {
    expect(chainPlan(c, 0)).toEqual({ mush: [0, 0], alcohol: [0, 0] })
    expect(chainPlan(c, NaN)).toEqual({ mush: [0, 0], alcohol: [0, 0] })
  })
})
