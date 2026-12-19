// Reads the bay feature's saved layout ("bay:layout") and works out kJ/night per chargeable item.
// BayItemLike is the subset of the bay model's BayItem this tab needs.
import type { Machine } from './projection'
import { shapeCells } from '../bay/model'
import { readAllBays } from '../../lib/combineBays'
import { ENTRIES } from '../reference/data'
import { CELL_PRESETS, MACHINE_PRESETS } from './data'

type Cell = [number, number]
export interface BayItemLike {
  uid: string; catalogId?: string; name: string; w: number; h: number; x: number; y: number
  rot: 0 | 1 | 2 | 3; kind: 'bloc' | 'target' | 'other'; cells?: Cell[]; need?: number; charge?: { now: number; max: number }
}

export const KJ_PER_BLOC = 2 // per edge-adjacent PowerBloc; 4 with the Commercial Grade PSU (the bay's psu flag, see readPerBloc)

/** Grid cells an item occupies, using the bay editor's rotation rule so both tabs agree. */
export const occupied = (it: BayItemLike): Cell[] => shapeCells(it).map(([x, y]): Cell => [x + it.x, y + it.y])

export interface BayTarget { name: string; kj: number; catalogId?: string; need?: number; charge?: { now: number; max: number } }

/** Chargeable items of the active bay with kJ/night from edge-adjacent blocs (each bloc counts once per item). */
export function bayTargets(items: BayItemLike[], perBloc = KJ_PER_BLOC): BayTarget[] {
  const key = ([x, y]: Cell) => `${x},${y}`
  const blocs = items.filter((i) => i.kind === 'bloc').map((b) => new Set(occupied(b).map(key)))
  return items.filter((i) => i.kind === 'target').map((t) => {
    const near = new Set(occupied(t).flatMap(([x, y]) => [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map((c) => key(c as Cell))))
    const kj = perBloc * blocs.filter((b) => [...b].some((c) => near.has(c))).length
    return { name: t.name, kj, ...(t.catalogId ? { catalogId: t.catalogId } : {}), ...(t.need ? { need: t.need } : {}), ...(t.charge ? { charge: t.charge } : {}) }
  })
}

/** Every bay's items (side by side) from the raw localStorage value, or null when missing / not the expected shape. */
export function readBay(raw: string | null): BayItemLike[] | null {
  try {
    const bay = readAllBays(() => raw)
    const items = bay?.items ?? null
    return items?.some((i) => i?.kind === 'target') ? items : null
  } catch {
    return null
  }
}

export interface ConverterCost { name: string; draw: number; credits: number; floor: boolean }
/**
 * Machines running on a Current Converter (in a bay or on the shop floor) and what each costs a night:
 * draw x the converter's credits per kJ, both read from the save (CURRENT_CONVERTER_RATE_FLOAT).
 */
export function converterCosts(raw: string | null): ConverterCost[] {
  let floor: unknown = [], fixed: unknown = []
  try {
    const r = JSON.parse(raw ?? 'null') as { floor?: unknown; fixed?: unknown } | null
    floor = r?.floor ?? []
    fixed = r?.fixed ?? []
  } catch {
    // unreadable: no floor
  }
  type Conv = { name: string; no?: number; converter?: { draw: number; rate: number } }
  const bayItems = (readAllBays(() => raw)?.items ?? []) as Conv[]
  const row = (it: Conv, onFloor: boolean): ConverterCost[] => {
    const c = it.converter
    return c && Number.isFinite(c.draw) && Number.isFinite(c.rate) && c.draw > 0
      ? [{ name: it.name + (it.no ? ` ${it.no}` : ''), draw: c.draw, credits: Math.round(c.draw * c.rate), floor: onFloor }]
      : []
  }
  const list = (v: unknown) => (Array.isArray(v) ? (v as Conv[]) : [])
  return [...bayItems.flatMap((it) => row(it, false)), ...list(floor).flatMap((it) => row(it, true)), ...list(fixed).flatMap((it) => row(it, false))]
}

/** kJ per PowerBloc from a raw "bay:layout" value: doubled when the shop has the Commercial Grade PSU. */
export function readPerBloc(raw: string | null): number {
  return readAllBays(() => raw)?.psu ? 2 * KJ_PER_BLOC : KJ_PER_BLOC
}

const NOT_CONSUMERS = new Set(['Power', 'Storage', 'Item', 'Vendor'])
const lower = (s?: string) => s?.trim().toLowerCase()

/**
 * kJ a bay item draws per night: the MACHINE_PRESETS draw, null for a machine with no known fixed draw, or 'skip'
 * when it doesn't use power (PowerBlocs, energy cells, seed packs, power/storage items, a sourced "None").
 * Matches the catalog id through the reference data first, then the item's own name.
 */
export function bayDraw(it: { catalogId?: string; name: string; kind?: string; need?: number }): number | null | 'skip' {
  if (it.kind === 'bloc') return 'skip'
  if (it.need) return it.need // the machine's own draw, modules included, as the Machine Bay knows it (save or base)
  const entry = ENTRIES.find((e) => e.id === it.catalogId)
  const names = [lower(entry?.name), lower(it.name)]
  const preset = MACHINE_PRESETS.find((p) => names.includes(lower(p.name)))
  if (preset) return preset.draw
  // Save imports name loose cells e.g. 'Energy Cell Item', so match cell words, not only exact preset names.
  if (it.catalogId === 'energy-cell' || CELL_PRESETS.some((c) => names.includes(lower(c.name))) || /energy cell|battery|power cell/i.test(it.name)) return 'skip'
  if (it.catalogId === 'my-seed' || /\bseed/i.test(it.name)) return 'skip'
  if (lower(it.name) === 'powerbloc') return 'skip'
  const power = entry?.stats.power
  if (entry && (NOT_CONSUMERS.has(entry.category) || (power?.value === 'None' && !power.unverified))) return 'skip'
  return null
}

// The battery as the save left it: real figures, so they win over a typed or assumed-full one.
const fromSave = (t: BayTarget) => (t.charge ? { capacity: t.charge.max, charge: Math.min(t.charge.now, t.charge.max), measured: true } : {})

/**
 * Sets each machine's received kJ from bay targets with the same name (case-insensitive, one target per machine).
 * Bay targets with no matching machine are added with their preset draw (null when unknown) and a full battery.
 * Targets that don't use power (see bayDraw) are left out.
 */
export function applyBay(machines: Machine[], targets: BayTarget[], capacity: number): Machine[] {
  const left = targets.filter((t) => bayDraw(t) !== 'skip')
  // Rows like "Energy Cell" with draw 0 came from the old bay fill; cells use no power, so drop them.
  const kept = machines.filter((m) => !(m.draw === 0 && bayDraw({ name: m.name }) === 'skip'))
  const next = kept.map((m) => {
    const i = left.findIndex((t) => lower(t.name) === lower(m.name))
    if (i < 0) return m
    const t = left.splice(i, 1)[0]
    // draw 0 is what the old bay fill wrote for every item; replace it with the preset (or unknown).
    const d = bayDraw(t)
    // the bay's draw is the save's real figure, so it wins over a typed or preset one
    return { ...m, received: t.kj, ...((m.draw === 0 || t.need) && d !== 'skip' ? { draw: d } : {}), ...fromSave(t) }
  })
  return [...next, ...left.map((t) => ({
    id: crypto.randomUUID(), name: t.name, capacity, charge: capacity, draw: bayDraw(t) as number | null, received: t.kj, ...fromSave(t),
  }))]
}
