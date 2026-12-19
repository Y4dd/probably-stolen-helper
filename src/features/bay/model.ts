// Bay editor data model: the shared "bay:layout" contract, footprints, placement checks and kJ scoring.
// Scoring rules: https://gamerblurb.com/guides/probably-stolen-power-bloc-guide (2 kJ per adjacent target per night,
// side contact only, blocs stack, same container). A target touching one bloc on several cells counts once (assumed).
import { ENTRIES } from '../reference/data'
import { MACHINES } from '../modules/data'
import { CUR } from './layouts'

export type BayKind = 'bloc' | 'target' | 'other' // bloc = PowerBloc; target = chargeable (machine with a cell, loose energy cell)
export type BayItem = {
  uid: string
  catalogId: string
  name: string
  w: number // unrotated footprint
  h: number
  x: number // top-left grid cell after rotation
  y: number
  rot: 0 | 1 | 2 | 3 // quarter turns clockwise; 1 and 3 swap width and height
  kind: BayKind
  cells?: [number, number][] // optional unrotated mask for non-rectangular items, relative to top-left
  need?: number // kJ the machine draws a night; charging these comes first
  stats?: { p: number; e: number; q: number } // a machine's module stats from the save, shown beside its name
  locked?: boolean // auto-arrange leaves it where it is
  charge?: { now: number; max: number } // kJ in its battery when the save was made
  converter?: { draw: number; rate: number } // runs on a Current Converter: kJ it draws a night, credits per kJ
  no?: number // save-order number among same-named machines in the save (see lib/partNo)
}
/** psu: the shop has the Commercial Grade Power Supply Unit service, so each PowerBloc side gives 4 kJ, not 2. */
export type Bay = { name: string; w: number; h: number; items: BayItem[]; psu?: boolean }
/** floor: PowerBlocs, cells and machines lying on the shop floor at the last save, which auto-arrange may bring in. */
/** fixed: the vending machine and fountain from the save, kept only for what their Current Converters cost. */
export type BayStore = { bays: Bay[]; active: number; floor?: BayItem[]; fixed?: BayItem[] } // value of "bay:layout"

export const STORE_KEY = 'bay:layout'
export const KJ_PER_PAIR = 2 // without the Commercial Grade PSU
/** kJ a night for each PowerBloc touching a part: 2, or 4 with the Commercial Grade PSU (confirmed from a save's charge figures). */
export const kjPerBloc = (bay: Pick<Bay, 'psu'>) => (bay.psu ? 2 * KJ_PER_PAIR : KJ_PER_PAIR)
/** What auto-arrange aims for: machines' power draw first, or the most kJ in all. */
export type Goal = 'machines' | 'kj'
export const MAX_SIZE = 30

export type Rot = BayItem['rot']
type Shape = Pick<BayItem, 'w' | 'h' | 'rot' | 'cells'>

export const dims = (it: Shape) => (it.rot % 2 ? { w: it.h, h: it.w } : { w: it.w, h: it.h })

// Mask cells after rotation, relative to the rotated top-left. rot 1 turns 90 degrees clockwise:
// (cx, cy) -> (h-1-cy, cx). The game's own turn direction for masks is unverified (see docs/save-file.md).
export function shapeCells(it: Shape): [number, number][] {
  const base = it.cells ?? rectCells(it.w, it.h)
  const { w, h } = it
  return base.map(([cx, cy]): [number, number] =>
    it.rot === 0 ? [cx, cy] : it.rot === 1 ? [h - 1 - cy, cx] : it.rot === 2 ? [w - 1 - cx, h - 1 - cy] : [cy, w - 1 - cx],
  )
}

export const cellsOf = (it: BayItem): [number, number][] => shapeCells(it).map(([cx, cy]) => [it.x + cx, it.y + cy])

function rectCells(w: number, h: number): [number, number][] {
  const out: [number, number][] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push([x, y])
  return out
}

export type PlaceProblem = { reason: 'out' } | { reason: 'overlap'; with: BayItem }

// null = fits. Items whose uid equals ignoreUid (the one being moved) don't block.
export function canPlace(bay: Bay, item: BayItem, ignoreUid = item.uid): PlaceProblem | null {
  const mine = cellsOf(item)
  if (mine.some(([x, y]) => x < 0 || y < 0 || x >= bay.w || y >= bay.h)) return { reason: 'out' }
  const taken = new Set(mine.map(([x, y]) => x + ',' + y))
  for (const o of bay.items) {
    if (o.uid === ignoreUid) continue
    if (cellsOf(o).some(([x, y]) => taken.has(x + ',' + y))) return { reason: 'overlap', with: o }
  }
  return null
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

// kJ/night plus, per target uid, how many PowerBlocs charge it.
/** Pairs that count toward a machine's need weigh this much more with the 'machines' goal. */
export const NEED_WEIGHT = 2
/**
 * Search score in pair units: every pair counts, and with the 'machines' goal pairs that cover a machine's power need
 * count three times (the solver uses the same rule).
 */
export function bayValue(items: BayItem[], charged: Map<string, number>, per = KJ_PER_PAIR, goal: Goal = 'machines') {
  let pairs = 0, covered = 0
  for (const it of items) {
    const n = charged.get(it.uid) ?? 0
    pairs += n
    if (it.need) covered += Math.min(n, Math.ceil(it.need / per))
  }
  return pairs + (goal === 'machines' ? NEED_WEIGHT * covered : 0)
}

/** kJ a night that reaches machines' needs, and the total they need. */
export function fedKj(bay: Pick<Bay, 'items' | 'psu'>) {
  const { charged } = scoreBay(bay)
  const per = kjPerBloc(bay)
  let fed = 0, need = 0
  for (const it of bay.items) if (it.need) { need += it.need; fed += Math.min(it.need, (charged.get(it.uid) ?? 0) * per) }
  return { fed, need }
}

export function scoreBay(bay: Pick<Bay, 'items' | 'psu'>, goal: Goal = 'machines'): { kj: number; value: number; charged: Map<string, number> } {
  const own = new Map<string, BayItem>()
  for (const it of bay.items) for (const [x, y] of cellsOf(it)) own.set(x + ',' + y, it)
  const charged = new Map<string, number>()
  let pairs = 0
  for (const b of bay.items) {
    if (b.kind !== 'bloc') continue
    const seen = new Set<string>()
    for (const [x, y] of cellsOf(b))
      for (const [dx, dy] of DIRS) {
        const o = own.get(x + dx + ',' + (y + dy))
        if (o && o !== b && o.kind === 'target') seen.add(o.uid)
      }
    pairs += seen.size
    for (const u of seen) charged.set(u, (charged.get(u) ?? 0) + 1)
  }
  const per = kjPerBloc(bay)
  return { kj: pairs * per, value: bayValue(bay.items, charged, per, goal), charged }
}

// First free spot scanning rows top to bottom, trying both orientations. null = no room.
export function firstFree(bay: Bay, item: BayItem): BayItem | null {
  for (let y = 0; y < bay.h; y++)
    for (let x = 0; x < bay.w; x++)
      for (const rot of [item.rot, ((item.rot + 1) % 4) as Rot]) {
        const c = { ...item, x, y, rot }
        if (!canPlace(bay, c)) return c
      }
  return null
}

export const newUid = () => Math.random().toString(36).slice(2, 10)

// ---- Catalog of pre-made items ----

export type CatalogItem = {
  catalogId: string
  name: string
  w: number
  h: number
  kind: BayKind
  cells?: [number, number][]
  group: 'basic' | 'yours' | 'machines'
  need?: number
}

const refFootprint = (id: string) => {
  const m = /^(\d+) x (\d+)$/.exec(ENTRIES.find((e) => e.id === id)?.stats.footprint?.value ?? '')
  return m ? { w: Number(m[1]), h: Number(m[2]) } : null
}

// Footprints from src/features/reference/data.ts (sourced there). "Your bay" items come from one player's in-game
// Machine Bay screenshot; their in-game names aren't confirmed, so they keep the player's own labels.
// Machines default to chargeable (assumes a cell is installed; editable per item).
export const CATALOG: CatalogItem[] = [
  { catalogId: 'powerbloc', name: 'PowerBloc', ...refFootprint('powerbloc')!, kind: 'bloc', group: 'basic' },
  { catalogId: 'energy-cell', name: 'Energy Cell', ...refFootprint('energy-cell')!, kind: 'target', group: 'basic' },
  // 1 x 2 like the Energy Cell, read from a real save's itemShape (Dec 2026); 250 kJ (energy/data.ts)
  { catalogId: 'energy-cell-mk2', name: 'Energy Cell (Mk. II)', w: 1, h: 2, kind: 'target', group: 'basic' },
  { catalogId: 'my-filter', name: 'Filter', w: 3, h: 4, kind: 'target', group: 'yours' },
  { catalogId: 'my-grow-tube', name: 'Grow tube', w: 3, h: 4, kind: 'target', group: 'yours' },
  { catalogId: 'my-grey-unit', name: 'Grey unit', w: 3, h: 3, kind: 'target', group: 'yours' },
  { catalogId: 'my-pink-unit', name: 'Pink unit', w: 3, h: 3, kind: 'target', group: 'yours' },
  { catalogId: 'my-spare', name: 'Spare cylinder', w: 1, h: 2, kind: 'other', group: 'yours' },
  { catalogId: 'my-green-cap', name: 'Green-capped item', w: 1, h: 2, kind: 'other', group: 'yours' },
  { catalogId: 'my-device', name: 'Device', w: 1, h: 2, kind: 'other', group: 'yours' },
  { catalogId: 'my-floppy', name: 'Floppy disk', w: 2, h: 1, kind: 'other', group: 'yours' },
  { catalogId: 'my-seed', name: 'Seed pack', w: 1, h: 1, kind: 'other', group: 'yours' },
  // Machines from the reference data; Power/Storage items are added below as not chargeable.
  ...ENTRIES.filter((e) => !['Power', 'Storage', 'Item', 'Salvage', 'Vendor'].includes(e.category)).flatMap((e) => {
    const f = refFootprint(e.id)
    const need = MACHINES.find((m) => m.name === e.name)?.power // base draw, no modules
    return f ? [{ catalogId: e.id, name: e.name, ...f, kind: 'target' as const, group: 'machines' as const, ...(need ? { need } : {}) }] : []
  }),
  // Power and storage items with a footprint; not charged (converters per CLAUDE.md; the rest unverified).
  ...['reactor', 'recharger', 'current-converter', 'storage-coordinator'].flatMap((id) => {
    const e = ENTRIES.find((x) => x.id === id), f = refFootprint(id)
    return e && f ? [{ catalogId: id, name: e.name, ...f, kind: 'other' as const, group: 'machines' as const }] : []
  }),
]

export const fromCatalog = (c: CatalogItem): BayItem => ({
  uid: newUid(),
  catalogId: c.catalogId,
  name: c.name,
  w: c.w,
  h: c.h,
  x: 0,
  y: 0,
  rot: 0,
  kind: c.kind,
  ...(c.cells ? { cells: c.cells } : {}),
  ...(c.need ? { need: c.need } : {}),
})

// Grid presets. Sizes from https://wikily.gg/probably-stolen/storage-bays ("Machine Bay 6 x 8",
// "Machine Bay (Expanded) 11 x 14"); single source; columns x rows assumed in the same order as the Expanded bay (11 x 14 matches one player's bay).
export const PRESETS = [
  { name: 'Machine Bay (Expanded)', w: 11, h: 14 },
  { name: 'Machine Bay', w: 6, h: 8 },
]

// ---- Wave 1 layout (cell lists) -> contract ----

export type Layout = { id: string; cells: [number, number][] }[]

const OLD_IDS: Record<string, string> = {
  '##': 'powerbloc', F1: 'my-filter', F2: 'my-filter', T1: 'my-grow-tube', T2: 'my-grow-tube', T3: 'my-grow-tube',
  GR: 'my-grey-unit', PK: 'my-pink-unit', cA: 'energy-cell', cB: 'energy-cell', cC: 'energy-cell', cD: 'energy-cell',
  s1: 'my-spare', s2: 'my-spare', g1: 'my-green-cap', g2: 'my-green-cap', fl: 'my-floppy', br: 'my-device',
  d1: 'my-device', d2: 'my-device', sd: 'my-seed',
}

export function fromLayout(layout: Layout, sparesCharged = false): BayItem[] {
  return layout.map(({ id, cells }) => {
    const c = CATALOG.find((k) => k.catalogId === OLD_IDS[id])
    if (!c) throw new Error(`unknown layout id ${id}`)
    const x = Math.min(...cells.map((p) => p[0]))
    const y = Math.min(...cells.map((p) => p[1]))
    const want = cells.map(([a, b]) => a + ',' + b).sort().join(' ')
    const item = { ...fromCatalog(c), x, y }
    if (c.catalogId === 'my-spare' && sparesCharged) item.kind = 'target'
    for (const rot of [0, 1, 2, 3] as Rot[]) {
      const got = cellsOf({ ...item, rot }).map(([a, b]) => a + ',' + b).sort().join(' ')
      if (got === want) return { ...item, rot }
    }
    throw new Error(`layout item ${id} matches no rotation of ${c.name}`)
  })
}

export const defaultStore = (sparesCharged = false): BayStore => ({
  bays: [{ ...PRESETS[0], items: fromLayout(CUR, sparesCharged) }],
  active: 0,
})

// ---- Reading "bay:layout" (written by this tab and by the save importer) ----

const int = (v: unknown, lo: number, hi: number) => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi

const stats = (v: unknown) => !!v && typeof v === 'object' && ['p', 'e', 'q'].every((k) => int((v as Record<string, unknown>)[k], -9999, 9999))

const converter = (v: unknown) => !!v && typeof v === 'object' && int((v as Record<string, unknown>).draw, 1, 999) && Number.isFinite((v as Record<string, unknown>).rate)

const charge = (v: unknown) => !!v && typeof v === 'object' && int((v as Record<string, unknown>).max, 1, 99999) && int((v as Record<string, unknown>).now, 0, 99999)

function cleanItem(v: unknown): BayItem | null {
  if (!v || typeof v !== 'object') return null
  const o = v as Record<string, unknown>
  if (!int(o.w, 1, MAX_SIZE) || !int(o.h, 1, MAX_SIZE) || !int(o.x, 0, MAX_SIZE) || !int(o.y, 0, MAX_SIZE)) return null
  if (!int(o.rot, 0, 3) || !['bloc', 'target', 'other'].includes(o.kind as string)) return null
  const w = o.w as number, h = o.h as number
  let cells: [number, number][] | undefined
  if (o.cells !== undefined) {
    if (!Array.isArray(o.cells) || !o.cells.length) return null
    if (!o.cells.every((c) => Array.isArray(c) && int(c[0], 0, w - 1) && int(c[1], 0, h - 1))) return null
    cells = o.cells.map((c) => [c[0], c[1]] as [number, number])
  }
  return {
    uid: typeof o.uid === 'string' && o.uid ? o.uid : newUid(),
    catalogId: typeof o.catalogId === 'string' ? o.catalogId : 'custom',
    name: typeof o.name === 'string' && o.name ? o.name : 'Item',
    w, h, x: o.x as number, y: o.y as number, rot: o.rot as Rot, kind: o.kind as BayKind,
    ...(cells ? { cells } : {}),
    ...(int(o.need, 0, 999) ? { need: o.need as number } : {}),
    ...(stats(o.stats) ? { stats: o.stats as BayItem['stats'] } : {}),
    ...(o.locked === true ? { locked: true } : {}),
    ...(charge(o.charge) ? { charge: o.charge as BayItem['charge'] } : {}),
    ...(converter(o.converter) ? { converter: o.converter as BayItem['converter'] } : {}),
    ...(int(o.no, 1, 999) ? { no: o.no as number } : {}),
  }
}

// Validate anything read from storage. Bad items, out-of-bounds items, overlaps and duplicate uids are dropped
// rather than crashing the tab; with no usable bay we fall back to the default.
export function normalizeStore(raw: unknown, fallback: () => BayStore = defaultStore): BayStore {
  const r = raw as Partial<BayStore> | null
  if (!r || !Array.isArray(r.bays)) return fallback()
  const bays: Bay[] = []
  for (const b of r.bays) {
    if (!b || !int(b.w, 1, MAX_SIZE) || !int(b.h, 1, MAX_SIZE)) continue
    const bay: Bay = { name: typeof b.name === 'string' && b.name ? b.name : 'Bay', w: b.w, h: b.h, items: [], ...(b.psu === true ? { psu: true } : {}) }
    const uids = new Set<string>()
    for (const v of Array.isArray(b.items) ? b.items : []) {
      let it = cleanItem(v)
      if (!it) continue
      // the pink unit was once drawn missing a corner; it is a full 3 × 3. Keep the old shape only if the full one would overlap.
      if (it.catalogId === 'my-pink-unit' && it.cells) {
        const { cells: _old, ...full } = it
        if (!canPlace(bay, full)) it = full
      }
      if (uids.has(it.uid)) it.uid = newUid()
      if (canPlace(bay, it)) continue
      uids.add(it.uid)
      bay.items.push(it)
    }
    bays.push(bay)
  }
  if (!bays.length) return fallback()
  const floor = (Array.isArray(r.floor) ? r.floor : []).flatMap((v) => cleanItem(v) ?? [])
  const fixed = (Array.isArray(r.fixed) ? r.fixed : []).flatMap((v) => cleanItem(v) ?? [])
  return { bays, active: int(r.active, 0, bays.length - 1) ? (r.active as number) : 0, ...(floor.length && { floor }), ...(fixed.length && { fixed }) }
}

// True when a bay still holds the built-in example layout (same items in the same spots; uids and the
// spare-cylinder charge setting are ignored).
export function isExample(bay: Bay): boolean {
  const key = (items: BayItem[]) => items.map((i) => `${i.catalogId}@${i.x},${i.y},${i.rot}`).sort().join(' ')
  const ex = defaultStore().bays[0]
  return bay.w === ex.w && bay.h === ex.h && key(bay.items) === key(ex.items)
}
