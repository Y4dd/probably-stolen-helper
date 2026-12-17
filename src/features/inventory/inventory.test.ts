import { describe, expect, it } from 'vitest'
import { addOrMerge, byCategory, CATEGORY_COLORS, categoryColor, DEFAULT_CATEGORIES, fillTone, filterAndSort, parseCsv, parseJson, showMoney, toCsv, toJson, totals, USER_HUES, type Item } from './inventory'

const items: Item[] = [
  { id: 'a', name: 'Grow tube', category: 'Machines', quantity: 2, unitCost: 100, unitValue: 150, location: 'Machine Bay', notes: '' },
  { id: 'b', name: 'Cell, "big"', category: 'Energy cells', quantity: 3, unitCost: 10.5, unitValue: 8, location: 'Storage', notes: 'line1\nline2' },
]
const strip = (list: Item[]) => list.map(({ id: _id, ...r }) => r)

describe('totals', () => {
  it('sums quantity, cost, value and profit', () => {
    expect(totals(items)).toEqual({ lines: 2, count: 5, cost: 231.5, value: 324, profit: 92.5 })
    expect(totals([])).toEqual({ lines: 0, count: 0, cost: 0, value: 0, profit: 0 })
  })
})

describe('JSON', () => {
  it('round-trips without ids', () => {
    expect(parseJson(toJson(items))).toEqual({ items: strip(items) })
  })
  it('rejects bad JSON, non-arrays, empty arrays and bad rows', () => {
    expect(parseJson('{oops')).toHaveProperty('error')
    expect(parseJson('{"name":"x"}')).toHaveProperty('error')
    expect(parseJson('[]')).toHaveProperty('error')
    const res = parseJson('[{"name":"ok","quantity":1},{"name":"","quantity":-1},{"name":"x","quantity":1,"unitCost":"abc"}]')
    expect('error' in res && res.error).toMatch(/Item 2: name is required, quantity/)
    expect('error' in res && res.error).toMatch(/Item 3: unit cost/)
  })
})

describe('CSV', () => {
  it('round-trips quotes, commas and newlines', () => {
    const csv = toCsv(items)
    expect(csv.split('\r\n')[0]).toBe('name,category,quantity,unitCost,unitValue,location,notes')
    expect(parseCsv(csv)).toEqual({ items: strip(items) })
  })
  it('accepts reordered columns, missing optional ones, BOM and blank money', () => {
    const res = parseCsv('﻿quantity,name,unitCost\n4,Seed pack,\n')
    expect(res).toEqual({
      items: [{ name: 'Seed pack', category: '', quantity: 4, unitCost: 0, unitValue: 0, location: '', notes: '' }],
    })
  })
  it('rejects missing headers and bad rows with row numbers', () => {
    expect(parseCsv('')).toHaveProperty('error')
    expect('error' in parseCsv('title,qty\nx,1') && parseCsv('title,qty\nx,1')).toBeTruthy()
    const res = parseCsv('name,quantity\nok,1\nbad,1.5\n,2')
    expect('error' in res && res.error).toMatch(/Row 3: quantity/)
    expect('error' in res && res.error).toMatch(/Row 4: name is required/)
    expect(parseCsv('name,quantity,notes\na,1,"oops\nb,2,x')).toHaveProperty('error')
  })
})

describe('filterAndSort', () => {
  it('searches, filters by category and sorts both ways', () => {
    expect(filterAndSort(items, 'storage', '', 'name', true).map((i) => i.id)).toEqual(['b'])
    expect(filterAndSort(items, '', 'Machines', 'name', true).map((i) => i.id)).toEqual(['a'])
    expect(filterAndSort(items, '', '', 'profit', false).map((i) => i.id)).toEqual(['a', 'b'])
    expect(filterAndSort(items, '', '', 'name', true).map((i) => i.id)).toEqual(['b', 'a'])
  })
})

describe('addOrMerge', () => {
  const input = { name: 'grow tube', category: '', quantity: 1, unitCost: 0, unitValue: 0, location: 'machine bay', notes: '' }
  it('tops up a matching line (ignoring case) and keeps old prices when none given', () => {
    const res = addOrMerge(items, input, 'new')
    expect(res.merged).toBe(true)
    expect(res.items).toHaveLength(2)
    expect(res.item).toMatchObject({ id: 'a', quantity: 3, unitCost: 100, unitValue: 150, category: 'Machines' })
    expect(addOrMerge(items, { ...input, unitValue: 175 }, 'new').item.unitValue).toBe(175)
  })
  it('tops up the first line of that name when no location is given', () => {
    expect(addOrMerge(items, { ...input, location: '' }, 'new').item).toMatchObject({ id: 'a', quantity: 3 })
  })
  it('adds a new line for a new name or another location', () => {
    const res = addOrMerge(items, { ...input, location: 'Storage' }, 'new')
    expect(res.merged).toBe(false)
    expect(res.items.at(-1)).toEqual({ ...input, location: 'Storage', id: 'new' })
    expect(addOrMerge(items, { ...input, name: 'Fridge' }, 'new').merged).toBe(false)
  })
})

describe('showMoney', () => {
  const base = { id: 'a', name: 'X', category: '', quantity: 1, unitCost: 0, unitValue: 0, location: '', notes: '' }
  it('follows the data until the player chooses', () => {
    expect(showMoney(null, [base])).toBe(false)
    expect(showMoney(null, [base, { ...base, unitValue: 5 }])).toBe(true)
    expect(showMoney(null, [{ ...base, unitCost: 2 }])).toBe(true)
    expect(showMoney(false, [{ ...base, unitCost: 2 }])).toBe(false)
    expect(showMoney(true, [])).toBe(true)
  })
})

describe('categoryColor, fillTone, byCategory', () => {
  it('gives fixed and stable colours, none for blank', () => {
    expect(categoryColor('Energy cells')).toBe('#ffad4a')
    expect(categoryColor(' machines ')).toBe(categoryColor('Machines'))
    expect(categoryColor('Power')).toBe(categoryColor('Power'))
    expect(categoryColor('')).toBeNull()
  })
  it('turns orange then red as storage fills', () => {
    expect(fillTone(10, null)).toBeNull()
    expect(fillTone(10, 0)).toBeNull()
    expect(fillTone(74, 100)).toBe('ok')
    expect(fillTone(75, 100)).toBe('warn')
    expect(fillTone(90, 100)).toBe('danger')
    expect(fillTone(120, 100)).toBe('danger')
  })
  it('groups counts by category, biggest first', () => {
    expect(byCategory(items)).toEqual([
      { category: 'Energy cells', count: 3, lines: 1 },
      { category: 'Machines', count: 2, lines: 1 },
    ])
  })
})

// OKLab distance; 0.05 is about where two fills stop reading as "the same colour" side by side.
const oklab = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
const dist = (a: string, b: string) => Math.hypot(...oklab(a).map((v, i) => v - oklab(b)[i]))

describe('category colours', () => {
  const fixed = Object.values(CATEGORY_COLORS)
  it('every default category has its own fixed colour', () => {
    for (const c of DEFAULT_CATEGORIES) expect(CATEGORY_COLORS[c.toLowerCase()], c).toBeDefined()
    expect(Object.keys(CATEGORY_COLORS)).toHaveLength(DEFAULT_CATEGORIES.length)
  })
  it('fixed and user colours are all distinct', () => {
    const all = [...fixed, ...USER_HUES]
    for (let i = 0; i < all.length; i++)
      for (let j = i + 1; j < all.length; j++) expect(dist(all[i], all[j]), `${all[i]} vs ${all[j]}`).toBeGreaterThan(0.05)
  })
  it('user categories never hash to the accent teal', () => {
    expect(USER_HUES).not.toContain('#4fd8c8')
    for (const name of ['Junk', 'Loot', 'Sell later', 'Gifts', 'Mine']) expect(USER_HUES).toContain(categoryColor(name))
  })
})
