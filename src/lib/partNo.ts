// Repeated part names get a number, so "Hydroponic System 2" names the same machine on the Machine Bay, Tonight,
// Energy, Modules and Inventory. A machine from the save keeps its save-order number (`no`), so it stays the same
// after auto-arrange; parts added by hand are numbered after those, in reading order (top row first, then left to right).
// Returns " 2" (a no-break space, so the number never wraps alone), or '' for a name used once.
type Placed = { name: string; x: number; y: number; no?: number }
export function partNo<T extends Placed>(items: readonly T[], it: T): string {
  if (it.no) return `\u00a0${it.no}`
  const same = items.filter((o) => o.name === it.name)
  const taken = Math.max(0, ...same.map((o) => o.no ?? 0))
  const loose = same.filter((o) => !o.no).sort((p, q) => p.y - q.y || p.x - q.x)
  return same.length > 1 ? `\u00a0${taken + loose.indexOf(it) + 1}` : ''
}
