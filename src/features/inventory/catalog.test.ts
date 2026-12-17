import { describe, expect, it } from 'vitest'
import { CATALOG, findCatalogItem, searchCatalog, type CatalogItem } from './catalog'

const fixture: CatalogItem[] = [
  { name: 'Energy Cell', category: 'Item' },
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
