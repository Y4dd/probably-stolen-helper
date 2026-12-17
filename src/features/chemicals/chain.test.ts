import { describe, expect, it } from 'vitest'
import { chainFor, chainPlan, rowChain } from './chain'
import { listText, shoppingList } from './calc'
import { SEED_RECIPES } from './recipes'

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

describe('rowChain', () => {
  it('splits the copied list into To buy and To make, the same way the page groups rows', () => {
    const rows = shoppingList(SEED_RECIPES, [{ recipeId: 'caffeine-pill', count: 1 }, { recipeId: 'dream-dust', count: 2 }], {}, {})
    expect(listText(rows, (r) => !!rowChain(r))).toBe('To buy:\n- 5 ml Caffeine\nTo make:\n- 4 ml Dream Cap Extract')
  })
  it('only makes ml amounts: the chain is sized in ml', () => {
    expect(rowChain({ name: 'Dream Cap Extract', unit: 'ml' })).toBeDefined()
    expect(rowChain({ name: 'Dream Cap Extract', unit: 'g' })).toBeUndefined()
  })
})
