// Pre-made item list for the "Add item" box, built read-only from the reference data and the seeded recipes.
// No new game facts here: names come from those files (which cite their sources); only the filtering is ours.
import { ENTRIES } from '../reference/data'
import { SEED_RECIPES } from '../chemicals/recipes'

export type CatalogItem = { name: string; category: string }

// Reference entries that are not things you can own: vendors, a salvage overview and a network upgrade.
const NOT_ITEMS = new Set(['ruined-machines', 'scrapping-upgrades'])
// Reference files Energy Cell and the water kit under a catch-all "Item" category, which read as a name suffix
// ("Energy Cell Item") in the suggestions. Use the inventory's own starter categories instead.
const CATEGORY_FOR: Record<string, string> = { 'energy-cell': 'Energy cells', 'water-testing': 'Tools' }

function build(): CatalogItem[] {
  const out: CatalogItem[] = []
  for (const e of ENTRIES) {
    if (e.category === 'Vendor' || NOT_ITEMS.has(e.id)) continue
    // "Screwdriver / Wire Cutter / Plasma Cutter" and "Water Testing Kit / AquaScan" are separate items.
    const category = CATEGORY_FOR[e.id] ?? (e.category === 'Item' ? 'Misc' : e.category)
    for (const name of e.name.split(' / ')) out.push({ name, category })
  }
  for (const r of SEED_RECIPES) {
    out.push({ name: r.name, category: 'Chemicals' })
    // Spelled exactly as the recipe does: Chemicals matches Inventory by name to fill "Have".
    for (const ing of r.ingredients) out.push({ name: ing.name, category: 'Chemicals' })
  }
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
// A trailing " Item" is ignored, so the old "Energy Cell Item" spelling still finds "Energy Cell".
const bare = (s: string) => s.trim().toLowerCase().replace(/\s+item$/, '')
export const findCatalogItem = (catalog: CatalogItem[], name: string) =>
  catalog.find((it) => it.name.toLowerCase() === name.trim().toLowerCase()) ??
  catalog.find((it) => bare(it.name) === bare(name))

// Which suggestion Enter should add, or -1 to add exactly what was typed. A suggestion the player arrowed to always
// wins; otherwise only the top hit, and only when its name starts with what was typed ("saltpeter" must not add
// "Gunpowder mix" just because the mix lists saltpeter).
export function enterPick(matches: CatalogItem[], query: string, active: number, arrowed: boolean): number {
  if (arrowed) return matches[active] ? active : -1
  const q = query.trim().toLowerCase()
  return q && matches[0]?.name.toLowerCase().startsWith(q) ? 0 : -1
}
