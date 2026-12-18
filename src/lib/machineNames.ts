// Display names for Energy's machine rows that match the Machine Bay's numbered tiles ("Water Purifier 2").
// Display only: stored names stay as they are, because Energy matches bay targets and preset draws by plain name.
import { partNo } from './partNo'

type Row = { id: string; name: string }
type Tile = { name: string; x: number; y: number; kind?: string }

const key = (s: string) => s.trim().toLowerCase()

/**
 * id -> name to show. A name used once keeps its plain form. For a repeated name, the k-th row in stored order is the
 * k-th bay target of that name in the bay's own item order (the order Energy's bay fill pairs them in), shown with
 * that tile's reading-order number. Rows beyond the bay's tiles, or with no bay, are numbered in stored order.
 */
export function machineNames(rows: readonly Row[], bayItems: readonly Tile[] = []): Map<string, string> {
  const out = new Map<string, string>()
  const targets = bayItems.filter((t) => t.kind === undefined || t.kind === 'target')
  const seen = new Map<string, number>()
  for (const r of rows) {
    const k = key(r.name)
    const same = rows.filter((o) => key(o.name) === k).length
    if (same < 2) { out.set(r.id, r.name); continue }
    const nth = seen.get(k) ?? 0
    seen.set(k, nth + 1)
    const tile = targets.filter((t) => key(t.name) === k)[nth]
    out.set(r.id, tile ? r.name + partNo(targets, tile) : `${r.name}\u00a0${nth + 1}`)
  }
  return out
}
