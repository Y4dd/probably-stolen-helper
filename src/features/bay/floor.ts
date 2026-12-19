// "Use parts from the shop floor" (Machine Bay option, off by default): PowerBlocs, cells and machines lying on the
// shop floor at the last save join auto-arrange. They start in the first free spots, the search moves them like any
// part, and the ones that end up doing nothing stay on the floor.
import { firstFree, type Bay, type BayItem } from './model'
import { results } from './results'

const TAG = 'floor:'
export const fromFloor = (it: Pick<BayItem, 'uid'>) => String(it.uid).startsWith(TAG)

/** The bays with the floor parts in their first free spots, biggest first; parts with no room anywhere are returned. */
export function placeFloor(bays: Bay[], floor: BayItem[]): { bays: Bay[]; noRoom: BayItem[] } {
  const out = bays.map((b) => ({ ...b, items: [...b.items] }))
  const noRoom: BayItem[] = []
  for (const it of [...floor].sort((a, b) => b.w * b.h - a.w * a.h)) {
    const part = { ...it, uid: TAG + it.uid, locked: undefined }
    const spot = out.reduce<{ b: Bay; at: BayItem } | null>((got, b) => got ?? ((at) => (at ? { b, at } : null))(firstFree(b, part)), null)
    if (spot) spot.b.items.push(spot.at)
    else noRoom.push(it)
  }
  return { bays: out, noRoom }
}

/**
 * Floor parts that do nothing where the search put them (a PowerBloc touching nothing chargeable, or a cell or
 * machine no PowerBloc charges) go back to the floor; repeated, since taking out a cell can leave a bloc idle.
 * Returns the bays without them and the parts to carry in, by bay.
 */
export function keepHelpful(bays: Bay[]): { bays: Bay[]; brought: { item: BayItem; to: string }[] } {
  let out = bays
  for (let changed = true; changed;) {
    changed = false
    out = out.map((b) => {
      const r = results(b)
      const charged = new Set(r.charged.map((c) => c.item.uid)), idle = new Set(r.idleBlocs.map((i) => i.uid))
      const items = b.items.filter((it) => !fromFloor(it) || (it.kind === 'bloc' ? !idle.has(it.uid) : charged.has(it.uid)))
      if (items.length < b.items.length) changed = true
      return { ...b, items }
    })
  }
  return { bays: out, brought: out.flatMap((b) => b.items.filter(fromFloor).map((item) => ({ item, to: b.name }))) }
}

/** "3 x PowerBloc to Machine Bay 1, Energy Cell to Machine Bay 2" */
export function broughtSay(brought: { item: BayItem; to: string }[]): string {
  const tally = new Map<string, number>()
  for (const b of brought) tally.set(`${b.item.name} to ${b.to}`, (tally.get(`${b.item.name} to ${b.to}`) ?? 0) + 1)
  return [...tally].map(([t, n]) => (n > 1 ? `${n} x ${t}` : t)).join(', ')
}

/** What stays on the floor after Apply: parts not brought in (gone: floor uids used up elsewhere, e.g. a cell fitted into a machine). */
export const floorLeft = (floor: BayItem[], bays: Bay[], gone: string[] = []) => {
  const used = new Set([...bays.flatMap((b) => b.items.filter(fromFloor).map((i) => i.uid)), ...gone])
  return floor.filter((f) => !used.has(TAG + f.uid))
}
