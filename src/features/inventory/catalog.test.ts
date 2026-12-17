import { describe, expect, it } from 'vitest'
import { CATALOG, enterPick, findCatalogItem, searchCatalog, type CatalogItem } from './catalog'
import { SEED_RECIPES } from '../chemicals/recipes'
import { inventoryAmounts, shoppingList } from '../chemicals/calc'

const fixture: CatalogItem[] = [
  { name: 'Energy Cell', category: 'Energy cells' },
  { name: 'PowerBloc', category: 'Power' },
  { name: 'Recharger', category: 'Power' },
  { name: 'Caffeine Pill', category: 'Chemicals' },
  { name: 'Vial of "Dream Dust"', category: 'Chemicals' },
  { name: 'Moisture Farm', category: 'Water, wine & chemistry' },
]
const names = (q: string, limit?: number) => searchCatalog(fixture, q, limit).map((i) => i.name)

describe('searchCatalog', () => {
  it('returns nothing for a blank query', () => {
    expect(names('')).toEqual([])
    expect(names('   ')).toEqual([])
  })
  it('is case-insensitive and ranks name prefix, then word prefix, then anywhere', () => {
    expect(names('c')).toEqual(['Caffeine Pill', 'Energy Cell', 'Moisture Farm', 'PowerBloc', 'Recharger', 'Vial of "Dream Dust"'])
    expect(names('POWER')).toEqual(['PowerBloc', 'Recharger'])
    expect(names('dream')).toEqual(['Vial of "Dream Dust"'])
  })
  it('needs every word, matching name or category', () => {
    expect(names('pill chem')).toEqual(['Caffeine Pill'])
    expect(names('cell power')).toEqual([])
  })
  it('respects the limit', () => {
    expect(names('e', 2)).toHaveLength(2)
  })
})

describe('findCatalogItem', () => {
  it('matches a whole name ignoring case and spaces', () => {
    expect(findCatalogItem(fixture, '  powerbloc ')).toEqual({ name: 'PowerBloc', category: 'Power' })
    expect(findCatalogItem(fixture, 'Power')).toBeUndefined()
  })
})

describe('CATALOG', () => {
  it('is built from reference data and recipes, without vendors or duplicates', () => {
    expect(CATALOG.length).toBeGreaterThan(10)
    expect(CATALOG.some((i) => i.category === 'Vendor')).toBe(false)
    expect(CATALOG.some((i) => i.category === 'Chemicals')).toBe(true)
    expect(CATALOG.some((i) => i.name.includes(' / '))).toBe(false)
    const lower = CATALOG.map((i) => i.name.toLowerCase())
    expect(new Set(lower).size).toBe(lower.length)
  })
})

describe('catalog and Chemicals', () => {
  it('lists every recipe ingredient under Chemicals, spelled as the recipe does', () => {
    for (const ing of SEED_RECIPES.flatMap((r) => r.ingredients)) {
      expect(findCatalogItem(CATALOG, ing.name)).toEqual({ name: ing.name, category: 'Chemicals' })
    }
  })
  it('a catalog-picked ingredient fills Have in the shopping list', () => {
    const r = SEED_RECIPES[0]
    const picked = findCatalogItem(CATALOG, r.ingredients[0].name)!
    const have = inventoryAmounts([{ name: picked.name, quantity: 3 }])
    expect(shoppingList(SEED_RECIPES, [{ recipeId: r.id, count: 1 }], have, {})[0].inventory).toBe(3)
  })
  it('has no catch-all "Item" category and still finds names typed with an "Item" suffix', () => {
    expect(CATALOG.some((i) => i.category === 'Item')).toBe(false)
    expect(findCatalogItem(CATALOG, 'Energy Cell Item')?.name).toBe('Energy Cell')
  })
})

describe('enterPick', () => {
  const m = [{ name: 'Gunpowder mix', category: 'Chemicals' }, { name: 'Saltpeter', category: 'Chemicals' }]
  it('adds what was typed when the top hit does not start with it', () => {
    expect(enterPick(m, 'saltpeter', 0, false)).toBe(-1)
  })
  it('auto-picks a top hit that starts with the query', () => {
    expect(enterPick(m, 'gunp', 0, false)).toBe(0)
    expect(enterPick(m, '  ', 0, false)).toBe(-1)
  })
  it('keeps a suggestion the player arrowed to', () => {
    expect(enterPick(m, 'saltpeter', 1, true)).toBe(1)
    expect(enterPick([], 'x', 0, true)).toBe(-1)
  })
})
