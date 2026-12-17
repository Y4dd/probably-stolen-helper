import { describe, expect, it } from 'vitest'
import { chainBuys, chainFor, chainPlan, rowChain } from './chain'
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
  it('puts the raw inputs of what you make under To buy (dream caps as mush, alcohol at 5x)', () => {
    const rows = shoppingList(SEED_RECIPES, [{ recipeId: 'caffeine-pill', count: 1 }, { recipeId: 'dream-dust', count: 2 }], {}, {})
    const extra = chainBuys(rows)
    // 4 ml of extract: 8 to 10.5 ml of mush at a 38-50% yield, 40 to 52.6 ml of alcohol, rounded up
    expect(extra.map((b) => [b.name, b.min, b.max])).toEqual([['Dream Caps', 8, 11], ['Alcohol', 40, 53]])
    expect(listText(rows, (r) => !!rowChain(r), extra.map((b) => b.line))).toBe(
      'To buy:\n- 5 ml Caffeine\n- Dream Caps (for 8 to 11 ml of dream cap mush)\n- 40 to 53 ml Alcohol\nTo make:\n- 4 ml Dream Cap Extract')
    expect(chainBuys(shoppingList(SEED_RECIPES, [{ recipeId: 'caffeine-pill', count: 1 }], {}, {}))).toEqual([])
  })
  it('only makes ml amounts: the chain is sized in ml', () => {
    expect(rowChain({ name: 'Dream Cap Extract', unit: 'ml' })).toBeDefined()
    expect(rowChain({ name: 'Dream Cap Extract', unit: 'g' })).toBeUndefined()
  })
})
