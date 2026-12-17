// Reads the bay feature's saved layout ("bay:layout") and works out kJ/night per chargeable item.
// BayItemLike is the subset of the bay model's BayItem this tab needs.
import type { Machine } from './projection'
import { shapeCells } from '../bay/model'

type Cell = [number, number]
export interface BayItemLike {
  uid: string; name: string; w: number; h: number; x: number; y: number
  rot: 0 | 1 | 2 | 3; kind: 'bloc' | 'target' | 'other'; cells?: Cell[]
}
interface BayLike { name: string; w: number; h: number; items: BayItemLike[] }

export const KJ_PER_BLOC = 2 // CLAUDE.md: 2 kJ per edge-adjacent PowerBloc (4 with Commercial Grade PSU, not modelled here)

/** Grid cells an item occupies, using the bay editor's rotation rule so both tabs agree. */
export const occupied = (it: BayItemLike): Cell[] => shapeCells(it).map(([x, y]): Cell => [x + it.x, y + it.y])

/** Chargeable items of the active bay with kJ/night from edge-adjacent blocs (each bloc counts once per item). */
export function bayTargets(items: BayItemLike[], perBloc = KJ_PER_BLOC): { name: string; kj: number }[] {
  const key = ([x, y]: Cell) => `${x},${y}`
  const blocs = items.filter((i) => i.kind === 'bloc').map((b) => new Set(occupied(b).map(key)))
  return items.filter((i) => i.kind === 'target').map((t) => {
    const near = new Set(occupied(t).flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map((c) => key(c as Cell))))
    return { name: t.name, kj: perBloc * blocs.filter((b) => [...b].some((c) => near.has(c))).length }
  })
}

/** Active bay's items from the raw localStorage value, or null when missing / not the expected shape. */
export function readBay(raw: string | null): BayItemLike[] | null {
  try {
    const store = raw ? JSON.parse(raw) : null
    const bay: BayLike | undefined = store?.bays?.[store.active ?? 0]
    const items = Array.isArray(bay?.items) ? bay.items : null
    return items?.some((i) => i?.kind === 'target') ? items : null
  } catch {
    return null
  }
}

/**
 * Sets each machine's received kJ from bay targets with the same name (case-insensitive, one target per machine).
 * Bay targets with no matching machine are added, with draw from `drawFor` and a full default battery.
 */
export function applyBay(
  machines: Machine[], targets: { name: string; kj: number }[],
  drawFor: (name: string) => number, capacity: number,
): Machine[] {
  const left = [...targets]
  const next = machines.map((m) => {
    const i = left.findIndex((t) => t.name.toLowerCase() === m.name.toLowerCase())
    return i < 0 ? m : { ...m, received: left.splice(i, 1)[0].kj }
  })
  return [...next, ...left.map((t) => ({
    id: crypto.randomUUID(), name: t.name, capacity, charge: capacity, draw: drawFor(t.name), received: t.kj,
  }))]
}
