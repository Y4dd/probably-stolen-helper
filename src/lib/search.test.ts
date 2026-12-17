import { describe, expect, it } from 'vitest'
import { searchAll } from './search'
import { ENTRIES } from '../features/reference/data'

const tabs = [{ id: 'bay', name: 'Machine Bay' }, { id: 'energy', name: 'Energy' }]

describe('searchAll', () => {
  it('is empty for a blank query', () => {
    expect(searchAll('  ', tabs)).toEqual([])
  })
  it('finds tabs, recipes and reference entries with hash links', () => {
    const tab = searchAll('machine bay', tabs)[0]
    expect(tab).toMatchObject({ kind: 'Tab', href: '#bay' })
    expect(searchAll('dream dust', tabs).some((h) => h.kind === 'Recipe' && h.href === '#chemicals')).toBe(true)
    const e = ENTRIES[0]
    const ref = searchAll(e.name, tabs).find((h) => h.id === `ref-${e.id}`)!
    expect(ref.href).toBe(`#reference?q=${encodeURIComponent(e.name)}`)
  })
  it('caps the number of results', () => {
    expect(searchAll('a', tabs, undefined, 3)).toHaveLength(3)
  })
})
