import { describe, expect, it } from 'vitest'
import { inventoryAmounts, listText, migrateList, runsFor, shoppingList } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'

const recipe = (id: string, outputPerRun: number, ings: [string, number, string?][]): Recipe => ({
  id, name: id, machine: 'M', outputPerRun, outputUnit: 'item', time: '', sources: [], unverified: false, notes: '',
  ingredients: ings.map(([name, amount, unit = 'ml']) => ({ name, amount, unit })),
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

describe('shoppingList', () => {
  const a = recipe('a', 4, [['Water', 10], ['Salt', 1.5]])
  const b = recipe('b', 1, [['water', 2], ['Sugar', 1]])
  const recipes = [a, b]

  it('scales by whole runs, not by amount wanted', () => {
    const rows = shoppingList(recipes, [{ recipeId: 'a', count: 5 }], {}, {})
    expect(rows.map((r) => [r.name, r.needed])).toEqual([['Water', 20], ['Salt', 3]])
  })
  it('combines a shared ingredient across recipes (any case) before subtracting on hand once', () => {
    const rows = shoppingList(recipes, [{ recipeId: 'a', count: 4 }, { recipeId: 'b', count: 3 }], { water: 12 }, {})
    expect(rows.find((r) => r.name === 'Water')).toMatchObject({ needed: 16, onHand: 12, short: 4 })
    expect(rows.find((r) => r.name === 'Sugar')).toMatchObject({ needed: 3, short: 3, inventory: null })
  })
  it('lets a typed amount win over Inventory, and blank falls back', () => {
    const list = [{ recipeId: 'b', count: 3 }]
    expect(shoppingList(recipes, list, { sugar: 1 }, { Sugar: 5 })[1]).toMatchObject({ onHand: 5, overridden: true, short: 0 })
    expect(shoppingList(recipes, list, { sugar: 1 }, { Sugar: null })[1]).toMatchObject({ onHand: 1, overridden: false, short: 2 })
    expect(shoppingList(recipes, list, {}, { Sugar: NaN })[1]).toMatchObject({ onHand: 0, short: 3 })
  })
  it('never goes negative and treats negative on hand as 0', () => {
    const rows = shoppingList(recipes, [{ recipeId: 'b', count: 1 }], { water: 99 }, { Sugar: -4 })
    expect(rows.map((r) => r.short)).toEqual([0, 1])
  })
  it('skips deleted recipes and zero or NaN amounts', () => {
    const list = [{ recipeId: 'gone', count: 3 }, { recipeId: 'a', count: 0 }, { recipeId: 'b', count: NaN }]
    expect(shoppingList(recipes, list, {}, {})).toEqual([])
  })
  it('keeps the same name in different units apart', () => {
    const c = recipe('c', 1, [['Water', 1, 'l']])
    const rows = shoppingList([b, c], [{ recipeId: 'b', count: 1 }, { recipeId: 'c', count: 1 }], {}, {})
    expect(rows.map((r) => `${r.needed} ${r.unit}`)).toEqual(['2 ml', '1 ml', '1 l'])
  })
  it('has no false shortfall from float error', () => {
    const f = recipe('f', 1, [['A', 0.1], ['B', 0.6]])
    const rows = shoppingList([f], [{ recipeId: 'f', count: 3 }], {}, { A: 0.3, B: 1.8 })
    expect(rows.map((r) => [r.needed, r.short])).toEqual([[0.3, 0], [1.8, 0]])
  })
  it('works on seeded recipes: 5 Caffeine Pills and 2 Dream Dust', () => {
    const rows = shoppingList(SEED_RECIPES, [{ recipeId: 'caffeine-pill', count: 5 }, { recipeId: 'dream-dust', count: 2 }],
      inventoryAmounts([{ name: 'caffeine', quantity: 10 }]), {})
    expect(rows.map((r) => [r.name, r.needed, r.short])).toEqual([['Caffeine', 25, 15], ['Dream Cap Extract', 4, 4]])
  })
})

describe('inventoryAmounts', () => {
  it('matches by trimmed lower-case name and sums rows', () => {
    expect(inventoryAmounts([
      { name: ' Caffeine ', quantity: 2 }, { name: 'CAFFEINE', quantity: 3 }, { name: 'x', quantity: 'lots' }, null, { quantity: 1 },
    ])).toEqual({ caffeine: 5 })
  })
  it('ignores a corrupt saved value', () => {
    expect(inventoryAmounts({})).toEqual({})
    expect(inventoryAmounts(null)).toEqual({})
  })
})

describe('migrateList', () => {
  it('keeps a saved list, dropping bad lines', () => {
    expect(migrateList([{ recipeId: 'a', count: 2 }, { recipeId: 3 }, 'x'], null, null, SEED_RECIPES)).toEqual([{ recipeId: 'a', count: 2 }])
  })
  it('builds one line from the old single-recipe keys', () => {
    expect(migrateList(null, 'gunpowder', 7, SEED_RECIPES)).toEqual([{ recipeId: 'gunpowder', count: 7 }])
  })
  it('starts empty for a new user', () => {
    expect(migrateList(undefined, undefined, undefined, SEED_RECIPES)).toEqual([])
    expect(migrateList(undefined, 'deleted', -2, SEED_RECIPES)).toEqual([])
    expect(migrateList(null, 'gunpowder', -2, SEED_RECIPES)).toEqual([{ recipeId: 'gunpowder', count: 1 }])
    expect(migrateList(undefined, undefined, undefined, [])).toEqual([])
  })
})

describe('listText', () => {
  it('lists only what is short', () => {
    const rows = shoppingList(SEED_RECIPES, [{ recipeId: 'caffeine-pill', count: 2 }, { recipeId: 'dream-dust', count: 1 }], {},
      { 'Dream Cap Extract': 5 })
    expect(listText(rows)).toBe('To buy:\n- 10 ml Caffeine')
    expect(listText([])).toBe('Nothing to buy: you have everything.')
  })
})

describe('seed data', () => {
  it('every seeded recipe cites a source and has unique id', () => {
    for (const r of SEED_RECIPES) expect(r.sources.length).toBeGreaterThan(0)
    expect(new Set(SEED_RECIPES.map((r) => r.id)).size).toBe(SEED_RECIPES.length)
  })
})
