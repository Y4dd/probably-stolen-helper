import { describe, expect, it } from 'vitest'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS } from './data'
import { applyOverrides, filterEntries, MACHINE_CATEGORIES, queryFromHash, searchGuides, typeOfFilter } from './search'

const names = (q: string, c = '') => filterEntries(ENTRIES, q, c).map((e) => e.name)

describe('filterEntries', () => {
  it('returns everything for an empty query and no category', () => {
    expect(filterEntries(ENTRIES, '  ', '')).toHaveLength(ENTRIES.length)
  })
  it('matches names case-insensitively', () => {
    expect(names('POWERBLOC')).toContain('PowerBloc')
  })
  it('matches descriptions and stat values', () => {
    expect(names('ghostwater')).toContain('Moisture Farm')
    expect(names('4 x 7')).toEqual(['Vending Machine', 'Vending Fountain'])
  })
  it('requires every word to match', () => {
    expect(names('furnace ingot')).toEqual(['Furnace'])
  })
  it('filters by category', () => {
    const vendors = filterEntries(ENTRIES, '', 'Vendor')
    expect(vendors.length).toBeGreaterThan(0)
    expect(vendors.every((e) => e.category === 'Vendor')).toBe(true)
    expect(names('furnace', 'Vendor')).toEqual([])
  })
  it('filters by type', () => {
    const machines = filterEntries(ENTRIES, '', 'Machines')
    expect(machines.length).toBeGreaterThan(0)
    expect(machines.every((e) => (MACHINE_CATEGORIES as readonly string[]).includes(e.category))).toBe(true)
    expect(filterEntries(ENTRIES, '', 'Vendors')).toEqual(filterEntries(ENTRIES, '', 'Vendor'))
    expect(filterEntries(ENTRIES, '', 'Items').every((e) => e.category === 'Item')).toBe(true)
    const total = ['Machines', 'Items', 'Vendors', 'Salvage'].reduce((n, t) => n + filterEntries(ENTRIES, '', t).length, 0)
    expect(total).toBe(ENTRIES.length)
  })
  it('returns nothing when nothing matches', () => {
    expect(names('zzz-no-such-thing')).toEqual([])
  })
})

describe('typeOfFilter', () => {
  it('maps stored filters, old and new, to a Type', () => {
    expect(typeOfFilter('')).toBe('')
    expect(typeOfFilter('Machines')).toBe('Machines')
    expect(typeOfFilter('Power')).toBe('Machines')
    expect(typeOfFilter('Vendor')).toBe('Vendors')
    expect(typeOfFilter('Item')).toBe('Items')
    expect(typeOfFilter('Salvage')).toBe('Salvage')
    expect(typeOfFilter('gone')).toBe('')
  })
})

describe('searchGuides', () => {
  it('finds the extraction how-to and recipes that use Dream Cap', () => {
    const ids = searchGuides('dream cap').map((g) => g.id)
    expect(ids).toContain('dream-cap-extraction')
    expect(ids).toContain('recipe-dream-dust')
    expect(searchGuides('caffeine').map((g) => g.id)).toContain('recipe-caffeine-pill')
    expect(searchGuides('dream cap').every((g) => g.href === '#chemicals')).toBe(true)
  })
  it('returns nothing for an empty or unmatched query', () => {
    expect(searchGuides('  ')).toEqual([])
    expect(searchGuides('zzz-no-such-thing')).toEqual([])
  })
})

describe('queryFromHash', () => {
  it('reads q from a deep link', () => {
    expect(queryFromHash('#reference?q=dream%20cap')).toBe('dream cap')
    expect(queryFromHash('#reference?q=a+b')).toBe('a b')
    expect(queryFromHash('#reference')).toBeNull()
    expect(queryFromHash('#reference?x=1')).toBeNull()
    expect(queryFromHash('#reference?q=100%')).toBe('100%')
  })
})

describe('applyOverrides', () => {
  it('replaces a stat value, marks it edited and makes it searchable', () => {
    const edited = applyOverrides(ENTRIES, { 'furnace.cost': '999 Credits', 'aug-scanner.footprint': '1 x 1' })
    const furnace = edited.find((e) => e.id === 'furnace')!
    expect(furnace.stats.cost).toMatchObject({ value: '999 Credits', edited: true, src: 'bloxodes' })
    expect(edited.find((e) => e.id === 'aug-scanner')!.stats.footprint?.value).toBe('1 x 1')
    expect(filterEntries(edited, '999', '').map((e) => e.id)).toEqual(['furnace'])
    expect(ENTRIES.find((e) => e.id === 'furnace')!.stats.cost?.value).toBe('200 Credits')
  })
})

describe('data integrity', () => {
  it('has unique ids, known categories and sources on every stat', () => {
    expect(new Set(ENTRIES.map((e) => e.id)).size).toBe(ENTRIES.length)
    for (const e of ENTRIES) {
      expect(CATEGORIES).toContain(e.category)
      expect(SOURCES[e.src]).toBeDefined()
      for (const k of Object.keys(e.stats)) expect(STAT_KEYS).toContain(k)
      for (const s of Object.values(e.stats)) expect(SOURCES[s!.src]).toBeDefined()
    }
  })
})
