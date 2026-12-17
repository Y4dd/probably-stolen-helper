import { SEED_RECIPES } from '../chemicals/recipes'
import { CATEGORIES } from './data'
import type { Category, Entry, StatKey } from './data'

// User edits, keyed `${entryId}.${statKey}`. An edited stat counts as user-supplied, not sourced.
export type Overrides = Record<string, string>

export const overrideKey = (id: string, key: StatKey) => `${id}.${key}`

export function applyOverrides(entries: Entry[], overrides: Overrides): Entry[] {
  return entries.map((e) => {
    const stats = { ...e.stats }
    for (const [k, value] of Object.entries(overrides)) {
      const [id, key] = k.split('.') as [string, StatKey]
      if (id !== e.id) continue
      stats[key] = { ...stats[key], src: stats[key]?.src ?? e.src, value, edited: true }
    }
    return { ...e, stats }
  })
}

// The top-level Type control. Every category that isn't an item, vendor or salvage is a machine.
const NOT_MACHINES: Category[] = ['Item', 'Vendor', 'Salvage']
export const MACHINE_CATEGORIES = CATEGORIES.filter((c) => !NOT_MACHINES.includes(c))
export const TYPES = {
  Machines: MACHINE_CATEGORIES,
  Items: ['Item'],
  Vendors: ['Vendor'],
  Salvage: ['Salvage'],
} as const satisfies Record<string, readonly Category[]>
export type TypeName = keyof typeof TYPES

const isType = (f: string): f is TypeName => f in TYPES

/** The Type a filter belongs to: '' (all), a Type name, or the Type of a single category. */
export function typeOfFilter(filter: string): TypeName | '' {
  if (!filter || isType(filter)) return filter as TypeName | ''
  return (Object.keys(TYPES) as TypeName[]).find((t) => (TYPES[t] as readonly string[]).includes(filter)) ?? ''
}

const words = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean)

// `filter` is '' (everything), a Type name (Machines, Items, Vendors, Salvage) or one category.
// Case-insensitive match on name, description and every stat value; every word must match somewhere.
export function filterEntries(entries: Entry[], query: string, filter: string): Entry[] {
  const ws = words(query)
  const cats: readonly string[] | null = !filter ? null : isType(filter) ? TYPES[filter] : [filter]
  return entries.filter((e) => {
    if (cats && !cats.includes(e.category)) return false
    const hay = [e.name, e.description, e.category, ...Object.values(e.stats).map((s) => s?.value ?? '')]
      .join(' ')
      .toLowerCase()
    return ws.every((w) => hay.includes(w))
  })
}

// Recipes and how-tos that live on the Chemicals tab, so a search here still finds them.
export interface Guide {
  id: string
  title: string
  summary: string
  href: string
  text: string // searched, not shown
}

export const GUIDES: Guide[] = [
  {
    id: 'dream-cap-extraction',
    title: 'Dream Cap extraction',
    // Same facts and sources as chemicals/Extraction.tsx: probablystolen.org (5:1), whisperofthehouse.com (3-6x), allthings.how (60 °C).
    summary: 'Heat Dream Cap Mush with about 5x its volume of alcohol at 45 to 50 °C to make Dream Cap Extract.',
    href: '#chemicals',
    text: 'how to guide mushroom alcohol heating plate extract dream dust',
  },
  ...SEED_RECIPES.map((r) => ({
    id: `recipe-${r.id}`,
    title: r.name,
    summary: `Recipe: ${r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')} in the ${r.machine}.`,
    href: '#chemicals',
    text: `recipe ${r.notes}`,
  })),
]

/** Guides matching every word of the query; none for an empty query. */
export function searchGuides(query: string, guides: Guide[] = GUIDES): Guide[] {
  const ws = words(query)
  if (!ws.length) return []
  return guides.filter((g) => {
    const hay = `${g.title} ${g.summary} ${g.text}`.toLowerCase()
    return ws.every((w) => hay.includes(w))
  })
}

/** The `q` in a deep link like `#reference?q=dream%20cap`, or null. */
export function queryFromHash(hash: string): string | null {
  const i = hash.indexOf('?')
  return i < 0 ? null : new URLSearchParams(hash.slice(i + 1)).get('q')
}
