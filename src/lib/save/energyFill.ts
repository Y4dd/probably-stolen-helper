// "Use my bay" at import time: the bay a save brings in also fills Energy's Power monitor, so Tonight's verdict is
// complete without a trip to Energy. Composes Energy's own exports; no maths of its own.
import { applyBay, bayTargets, readBay, readPerBloc, type BayItemLike, type BayTarget } from '../../features/energy/bay'
import { CELL_PRESETS } from '../../features/energy/data'
import type { Machine } from '../../features/energy/projection'

export const ENERGY_KEY = 'energy:machines'

/** Energy's machine list after reading this bay store, or null when the bay has no powered machine to add. */
export function energyFromBay(prevRaw: string | null, bayStore: unknown): Machine[] | null {
  const raw = JSON.stringify(bayStore)
  const items = readBay(raw)
  if (!items) return null
  let prev: Machine[] = []
  try {
    const v = JSON.parse(prevRaw ?? 'null')
    if (Array.isArray(v)) prev = v
  } catch {
    // unreadable: start from an empty list
  }
  // machines on a cell outside the bays (shop floor, vending fountain or machine) get nothing from PowerBlocs
  const s = bayStore as { floor?: BayItemLike[]; fixed?: BayItemLike[] } | null
  const outside: BayTarget[] = [...(s?.floor ?? []), ...(s?.fixed ?? [])]
    .filter((t) => t.kind === 'target' && t.need)
    .map((t) => ({ name: t.name, kj: 0, need: t.need, ...(t.catalogId && { catalogId: t.catalogId }), ...(t.charge && { charge: t.charge }) }))
  const next = applyBay(prev, [...bayTargets(items, readPerBloc(raw)), ...outside], CELL_PRESETS[0].capacity)
  return next.length ? next : null
}
