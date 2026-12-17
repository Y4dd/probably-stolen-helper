import { describe, expect, it } from 'vitest'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS } from './data'
import { applyOverrides, filterEntries } from './search'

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
  it('returns nothing when nothing matches', () => {
    expect(names('zzz-no-such-thing')).toEqual([])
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
