// Palette grouping and short labels for the Machine Bay editor.
import { CATEGORIES, ENTRIES } from '../reference/data'
import type { CatalogItem } from './model'

export const MY_ITEMS = 'My items'
// Power first (where PowerBloc lives), then the machine families players build around.
const ORDER = ['Power', 'Production', 'Water, wine & chemistry', 'Plants & genetics', 'Animals & fish', 'Store & security', 'Storage']
export type PaletteGroup = { name: string; items: CatalogItem[] }

// Pinned items first (no heading), then real machines by Reference category (Power first), then the
// owner's own placeholder items (only while the example layout uses them: a loaded save has real game names).
// A query filters by name, case-insensitive; empty groups are dropped.
export function paletteGroups(catalog: CatalogItem[], query = '', mine = true): { pinned: CatalogItem[]; groups: PaletteGroup[] } {
  const q = query.trim().toLowerCase()
  const hit = (c: CatalogItem) => !q || c.name.toLowerCase().includes(q)
  const category = (c: CatalogItem) => ENTRIES.find((e) => e.id === c.catalogId)?.category ?? 'Other'
  const machines = catalog.filter((c) => c.group === 'machines' && hit(c))
  const names = [...new Set([...ORDER, ...CATEGORIES, 'Other'])] as string[]
  const groups = names
    .map((name) => ({ name, items: machines.filter((c) => category(c) === name) }))
    .concat({ name: MY_ITEMS, items: mine ? catalog.filter((c) => c.group === 'yours' && hit(c)) : [] })
    .filter((g) => g.items.length)
  return { pinned: catalog.filter((c) => c.group === 'basic' && hit(c)), groups }
}

// Label for a placed item that is `cells` wide. Keeps the full name when its longest word fits (about 4 characters
// per cell at the bay's label size), otherwise initials ("Energy Cell" -> "EC", "PowerBloc" -> "PB") or, for a
// single plain word, its first 3 letters. Never breaks a word.
export function shortLabel(name: string, cells: number): string {
  const words = name.split(/[\s-]+/).filter(Boolean)
  if (Math.max(...words.map((w) => w.length)) <= cells * 4) return name
  if (words.length > 1) return words.map((w) => w[0].toUpperCase()).join('').slice(0, 3)
  const caps = name.match(/[A-Z0-9]/g) ?? []
  return caps.length > 1 ? caps.join('').slice(0, 3) : name.slice(0, 3)
}
