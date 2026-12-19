import { describe, expect, it } from 'vitest'
import { CATALOG, defaultStore, isExample } from './model'
import { MY_ITEMS, paletteGroups, shortLabel } from './palette'

describe('palette', () => {
  it('pins PowerBloc and Energy Cell, groups machines by Reference category, puts placeholders last', () => {
    const { pinned, groups } = paletteGroups(CATALOG)
    expect(pinned.map((c) => c.name)).toEqual(['PowerBloc', 'Energy Cell', 'Energy Cell (Mk. II)'])
    expect(groups[0].name).toBe('Power')
    expect(groups.at(-1)!.name).toBe(MY_ITEMS)
    expect(groups.at(-1)!.items.some((c) => c.name === 'Grey unit')).toBe(true)
    expect(groups.find((g) => g.name === 'Production')!.items.some((c) => c.name === 'Furnace')).toBe(true)
    expect(groups.find((g) => g.name === 'Power')!.items.some((c) => c.name === 'Recharger')).toBe(true)
    const all = pinned.length + groups.reduce((n, g) => n + g.items.length, 0)
    expect(all).toBe(CATALOG.length)
  })

  it('leaves the placeholder items out when the bays have none of them', () => {
    expect(paletteGroups(CATALOG, '', false).groups.some((g) => g.name === MY_ITEMS)).toBe(false)
  })

  it('filters by name and drops empty groups', () => {
    const { pinned, groups } = paletteGroups(CATALOG, '  FURN ')
    expect(pinned).toEqual([])
    expect(groups.map((g) => g.items.map((c) => c.name))).toEqual([['Furnace']])
  })

  it('shortens labels that would break mid-word', () => {
    expect(shortLabel('Furnace', 3)).toBe('Furnace')
    expect(shortLabel('Energy Cell', 1)).toBe('EC')
    expect(shortLabel('PowerBloc', 2)).toBe('PB')
    expect(shortLabel('Device', 1)).toBe('Dev')
    expect(shortLabel('Green-capped item', 1)).toBe('GCI')
    expect(shortLabel('Seed pack', 1)).toBe('Seed pack') // both words fit
  })
})

describe('isExample', () => {
  it('recognises the built-in layout, with either spare setting, and nothing else', () => {
    const ex = defaultStore().bays[0]
    expect(isExample(ex)).toBe(true)
    expect(isExample(defaultStore(true).bays[0])).toBe(true)
    expect(isExample({ ...ex, items: ex.items.slice(1) })).toBe(false)
    expect(isExample({ ...ex, items: [] })).toBe(false)
  })
})
