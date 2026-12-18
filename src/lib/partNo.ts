// Repeated part names are numbered in reading order (top row first, then left to right), so "Hydroponic System 2"
// names the same tile on the Machine Bay, in its results and on Tonight. Returns " 2" (a no-break space, so the number never wraps alone), or '' for a name used once.
type Placed = { name: string; x: number; y: number }
export function partNo<T extends Placed>(items: readonly T[], it: T): string {
  const same = items.filter((o) => o.name === it.name).sort((p, q) => p.y - q.y || p.x - q.x)
  return same.length > 1 ? `\u00a0${same.indexOf(it) + 1}` : ''
}
