// What the bay produces, item by item: the Machine Bay's results panel. Pure, so the panel and tests share it.
import { cellsOf, kjPerBloc, scoreBay, type Bay, type BayItem } from './model'

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export type ChargedRow = { item: BayItem; blocs: number; kj: number }
export type Results = {
  kj: number
  /** Charged items, most kJ first, then by name. */
  charged: ChargedRow[]
  /** Chargeable items touching no PowerBloc. */
  uncharged: BayItem[]
  /** PowerBlocs touching nothing chargeable. */
  idleBlocs: BayItem[]
}

export function results(bay: Pick<Bay, 'items' | 'psu'>): Results {
  const { kj, charged } = scoreBay(bay)
  const own = new Map<string, BayItem>()
  for (const it of bay.items) for (const [x, y] of cellsOf(it)) own.set(x + ',' + y, it)
  const feeds = (b: BayItem) =>
    cellsOf(b).some(([x, y]) => DIRS.some(([dx, dy]) => {
      const o = own.get(x + dx + ',' + (y + dy))
      return !!o && o !== b && o.kind === 'target'
    }))
  const rows = bay.items
    .filter((it) => charged.has(it.uid))
    .map((item) => ({ item, blocs: charged.get(item.uid)!, kj: charged.get(item.uid)! * kjPerBloc(bay) }))
    .sort((a, b) => b.kj - a.kj || a.item.name.localeCompare(b.item.name))
  return {
    kj,
    charged: rows,
    uncharged: bay.items.filter((it) => it.kind === 'target' && !charged.has(it.uid)),
    idleBlocs: bay.items.filter((it) => it.kind === 'bloc' && !feeds(it)),
  }
}
