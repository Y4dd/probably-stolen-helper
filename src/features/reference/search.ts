import type { Entry, StatKey } from './data'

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

// Case-insensitive match on name, description and every stat value; every word must match somewhere.
export function filterEntries(entries: Entry[], query: string, category: string): Entry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((e) => {
    if (category && e.category !== category) return false
    const hay = [e.name, e.description, e.category, ...Object.values(e.stats).map((s) => s?.value ?? '')]
      .join(' ')
      .toLowerCase()
    return words.every((w) => hay.includes(w))
  })
}
