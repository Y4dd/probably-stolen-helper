// Auto-arrange over every bay at once: the bays sit side by side as one board, with walls (pinned 1 x 1 parts) in
// the column between them and below a shorter bay, so nothing straddles two bays and no PowerBloc charges across.
// The solver moves parts freely across the board; split() turns its answer back into the separate bays.
import type { Bay, BayItem } from './model'
import type { Groups } from './solver'

const WALL = 'bay-wall'

export type Joined = {
  bay: Bay
  split: (items: BayItem[]) => Bay[]
  /** Parts that end up in another bay than they started in. */
  changed: (items: BayItem[]) => { name: string; to: string }[]
  /** Board data for the solver's keep-categories-together term. */
  groups: (weight: number) => Groups
}

// Machine categories the user confirmed (Dec 19 2026); parts not listed (PowerBlocs, cells, chargers) go anywhere.
export const CATEGORIES: { name: string; machines: string[] }[] = [
  { name: 'Plants & genetics', machines: ['Hydroponic System', 'Old Hydroponic System', 'DNA Manipulator'] },
  { name: 'Chemistry', machines: ['Blender', 'Heating Plate', 'Chem Finisher', 'Evaporator'] },
  { name: 'Water & drinks', machines: ['Water Purifier', 'Moisture Farm', 'Bottle Printer', 'Fridge', 'AgeWell'] },
  { name: 'Production', machines: ['Furnace', '3D Printer', 'Cryptographic Desequencer'] },
  { name: 'Animals & fish', machines: ['Animal Cage', 'Livestock Feed Dispenser', 'Auto Butcher', 'Recirculating Aquaculture System', 'Cleaner Robot', 'Mouse Trap'] },
  { name: 'Store & security', machines: ['Alarm System', 'Mirage Projector', 'Vending Machine', 'Vending Fountain', 'Aug Scanner'] },
]
/** One point per machine kept out of its category's bay: about one PowerBloc side to a machine, so a few kJ. */
export const GROUP_WEIGHT = 3
const lower = (s: string) => s.trim().toLowerCase().replace(/ \d+$/, '') // 'Water Purifier 2' -> 'water purifier'
export const categoryOf = (name: string) => CATEGORIES.findIndex((c) => c.machines.some((m) => m.toLowerCase() === lower(name)))

/** 'Machine Bay 1: Chemistry, Production' per bay, plus the categories still split across bays. */
export function splitSummary(bays: Bay[]): { bays: string[]; split: string[] } {
  const inBay = bays.map((b) => new Set(b.items.map((i) => categoryOf(i.name)).filter((c) => c >= 0)))
  return {
    bays: bays.map((b, k) => `${b.name}: ${[...inBay[k]].sort().map((c) => CATEGORIES[c].name).join(', ') || 'no machines'}`),
    split: CATEGORIES.flatMap((c, i) => (inBay.filter((s) => s.has(i)).length > 1 ? [c.name] : [])),
  }
}

export function joinBays(bays: Bay[]): Joined {
  const off: number[] = []
  let W = 0
  for (const b of bays) { off.push(W); W += b.w + 1 }
  W -= 1
  const H = Math.max(...bays.map((b) => b.h))
  const home = new Map<string, number>() // uid on the board -> bay it started in
  const orig = new Map<string, string>() // uid on the board -> the bay's own uid
  const items: BayItem[] = bays.flatMap((b, k) => b.items.map((it) => {
    const uid = home.has(it.uid) ? `${k}:${it.uid}` : it.uid // two bays can hold the same uid
    home.set(uid, k)
    orig.set(uid, it.uid)
    return { ...it, uid, x: it.x + off[k] }
  }))
  const wall = (x: number, y: number): BayItem => ({ uid: `${WALL}:${x},${y}`, catalogId: WALL, name: 'Wall', w: 1, h: 1, x, y, rot: 0, kind: 'other', locked: true })
  bays.forEach((b, k) => {
    for (let y = b.h; y < H; y++) for (let x = off[k]; x < off[k] + b.w; x++) items.push(wall(x, y))
    if (k < bays.length - 1) for (let y = 0; y < H; y++) items.push(wall(off[k] + b.w, y))
  })
  const bayAt = (x: number) => off.findLastIndex((o) => o <= x)
  const split = (all: BayItem[]) => bays.map((b, k) => ({
    ...b,
    items: all.filter((it) => it.catalogId !== WALL && bayAt(it.x) === k).map((it) => ({ ...it, uid: orig.get(it.uid) ?? it.uid, x: it.x - off[k] })),
  }))
  const changed = (all: BayItem[]) => all.flatMap((it) => {
    const k = home.get(it.uid)
    return k !== undefined && bayAt(it.x) !== k ? [{ name: it.name, to: bays[bayAt(it.x)].name }] : []
  })
  const groups = (weight: number): Groups => ({
    of: Int32Array.from(items, (it) => (it.catalogId === WALL ? -1 : categoryOf(it.name))),
    bayOfCol: Int32Array.from({ length: W }, (_, x) => bayAt(x)),
    bays: bays.length,
    weight,
  })
  return { bay: { name: bays.map((b) => b.name).join(' + '), w: W, h: H, items, ...(bays.some((b) => b.psu) ? { psu: true } : {}) }, split, changed, groups }
}
