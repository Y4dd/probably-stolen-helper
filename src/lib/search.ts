// Header search: tabs, recipes and Reference entries, each result a hash link into its tab.
import { ENTRIES } from '../features/reference/data'
import { filterEntries } from '../features/reference/search'
import { SEED_RECIPES, type Recipe } from '../features/chemicals/recipes'

export type Hit = { id: string; label: string; kind: string; href: string }
export type TabInfo = { id: string; name: string }

export function searchAll(query: string, tabs: TabInfo[], recipes: Recipe[] = SEED_RECIPES, limit = 8): Hit[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const words = q.split(/\s+/)
  const has = (text: string) => words.every((w) => text.toLowerCase().includes(w))
  const hits: Hit[] = [
    ...tabs.filter((t) => has(t.name)).map((t) => ({ id: `tab-${t.id}`, label: t.name, kind: 'Tab', href: `#${t.id}` })),
    ...recipes
      .filter((r) => has(`${r.name} ${r.machine} ${r.ingredients.map((i) => i.name).join(' ')}`))
      .map((r) => ({ id: `recipe-${r.id}`, label: r.name, kind: 'Recipe', href: '#chemicals' })),
    // Name matches before description matches. The Reference tab reads "q" from its hash to show the entry.
    ...filterEntries(ENTRIES, query, '').sort((a, b) => Number(!has(a.name)) - Number(!has(b.name))).map((e) => ({
      id: `ref-${e.id}`, label: e.name, kind: e.category, href: `#reference?q=${encodeURIComponent(e.name)}`,
    })),
  ]
  return hits.slice(0, limit)
}
