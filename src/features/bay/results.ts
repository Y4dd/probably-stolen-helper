// What the bay produces, item by item: the Machine Bay's results panel. Pure, so the panel and tests share it.
import { cellsOf, kjPerBloc, scoreBay, type Bay, type BayItem } from './model'
import { SOON_NIGHTS } from '../energy/simulate'

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export type ChargedRow = { item: BayItem; blocs: number; kj: number }
/**
 * A loose cell already full (from the save) gains nothing tonight: swap it into the machine that runs out soonest, if
 * that is within SOON_NIGHTS (Energy's "soon"; nights = charge / (draw - kJ from the bay)), else into one under half
 * charge that isn't refilling (PowerBlocs giving more than it draws top it up anyway), else sell or keep it.
 */
export type FullCell = { item: BayItem; into: BayItem | null; nights: number | null; /** set when the machine is in another bay */ bay?: string }
export type Results = {
  kj: number
  /** Charged items, most kJ first, then by name. */
  charged: ChargedRow[]
  /** Chargeable items touching no PowerBloc. */
  uncharged: BayItem[]
  /** PowerBlocs touching nothing chargeable. */
  idleBlocs: BayItem[]
  /** Loose cells that were full when the save was made. */
  full: FullCell[]
}

/** others: the shop's other bays, so a full cell can go to a hungrier machine there. */
export function results(bay: Pick<Bay, 'items' | 'psu'>, others: Pick<Bay, 'items' | 'psu' | 'name'>[] = []): Results {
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
  // each machine with what its own bay's PowerBlocs give it a night, and that bay's name when it isn't this one
  const fed = new Map<BayItem, number>()
  const where = new Map<BayItem, string>()
  for (const [b, name] of [[bay, ''] as const, ...others.map((o) => [o, o.name] as const)]) {
    const c = b === bay ? charged : scoreBay(b).charged
    for (const it of b.items) if (it.kind === 'target' && it.need && it.charge) {
      fed.set(it, (c.get(it.uid) ?? 0) * kjPerBloc(b))
      if (b !== bay) where.set(it, name)
    }
  }
  const machines = [...fed.keys()]
  const net = (m: BayItem) => m.need! - fed.get(m)! // kJ its battery loses a night
  const nightsLeft = (m: BayItem) => Math.floor(m.charge!.now / net(m))
  const draining = machines.filter((m) => net(m) > 0 && nightsLeft(m) <= SOON_NIGHTS).sort((a, b) => nightsLeft(a) - nightsLeft(b))
  const low = machines.filter((m) => net(m) >= 0 && m.charge!.now < m.charge!.max / 2).sort((a, b) => a.charge!.now / a.charge!.max - b.charge!.now / b.charge!.max)
  const into = draining[0] ?? low[0] ?? null
  const full = bay.items
    .filter((it) => it.kind === 'target' && !it.need && it.charge && it.charge.now >= it.charge.max)
    .map((item) => ({ item, into, nights: into && draining[0] === into ? nightsLeft(into) : null, ...(into && where.has(into) && { bay: where.get(into) }) }))
  return {
    kj,
    charged: rows,
    full,
    uncharged: bay.items.filter((it) => it.kind === 'target' && !charged.has(it.uid)),
    idleBlocs: bay.items.filter((it) => it.kind === 'bloc' && !feeds(it)),
  }
}
