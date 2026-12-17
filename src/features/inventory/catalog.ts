// Pre-made item list for the "Add item" box, built read-only from the reference data and the seeded recipes.
// No new game facts here: names come from those files (which cite their sources); only the filtering is ours.
import { ENTRIES } from '../reference/data'
import { SEED_RECIPES } from '../chemicals/recipes'

export type CatalogItem = { name: string; category: string }

// Reference entries that are not things you can own: vendors, a salvage overview and a network upgrade.
const NOT_ITEMS = new Set(['ruined-machines', 'scrapping-upgrades'])

function build(): CatalogItem[] {
  const out: CatalogItem[] = []
  for (const e of ENTRIES) {
    if (e.category === 'Vendor' || NOT_ITEMS.has(e.id)) continue
    // "Screwdriver / Wire Cutter / Plasma Cutter" and "Water Testing Kit / AquaScan" are separate items.
    for (const name of e.name.split(' / ')) out.push({ name, category: e.category })
  }
  for (const r of SEED_RECIPES) out.push({ name: r.name, category: 'Chemicals' })
  const seen = new Set<string>()
  return out.filter((it) => !seen.has(it.name.toLowerCase()) && seen.add(it.name.toLowerCase()))
}

export const CATALOG: CatalogItem[] = build()

// Every typed word must appear in the name or category (case-insensitive). Names starting with the query come
// first, then names with a word starting with it, then the rest, each group alphabetical.
export function searchCatalog(catalog: CatalogItem[], query: string, limit = 8): CatalogItem[] {
  const q = query.trim().toLowerCase()
  const words = q.split(/\s+/).filter(Boolean)
  if (!words.length) return []
  const rank = (name: string) => {
    const n = name.toLowerCase()
    if (n.startsWith(q)) return 0
    if (n.split(/[\s"(-]+/).some((w) => w.startsWith(words[0]))) return 1
    return 2
  }
  return catalog
    .filter((it) => {
      const hay = `${it.name} ${it.category}`.toLowerCase()
      return words.every((w) => hay.includes(w))
    })
    .map((it) => ({ it, r: rank(it.name) }))
    .sort((a, b) => a.r - b.r || a.it.name.localeCompare(b.it.name))
    .slice(0, limit)
    .map((x) => x.it)
}

// Exact (case-insensitive) catalog match for a typed name, so typing a full name also fills the category.
export const findCatalogItem = (catalog: CatalogItem[], name: string) =>
  catalog.find((it) => it.name.toLowerCase() === name.trim().toLowerCase())
