// Writes an imported save into the tabs' existing localStorage keys, with a one-step undo.
// Pure apart from the Storage passed in, so it is tested without a browser.
import { newId, type Item } from '../../features/inventory/inventory'
import { normalizeStore, type Bay, type BayItem } from '../../features/bay/model'
import type { Piece } from '../../features/modules/layout'
import type { SaveMachine, SaveModule } from './parse'

export const INVENTORY_KEY = 'inventory:items'
export const SAVE_KEY = 'app:save'
export const SAVE_FOLDER = '%USERPROFILE%\\AppData\\LocalLow\\Questing Goose Studio\\Probably Stolen'

/** Last import, shown on Tonight. Value of "app:save". */
export type SaveRecord = { fileName: string; at: number; items: number; bays: number; v?: number }
/** Raise when the importer reads something new, so an older import asks to be loaded again. 2: Dec 19 2026 (categories, charge, machine numbers); 3: contraband, restricted and stolen marks; 4: contraband tier, markup and heat; 5: vending fixtures for converter costs. */
export const IMPORT_VERSION = 5
export const staleImport = (r: SaveRecord | null) => !!r && (r.v ?? 1) < IMPORT_VERSION

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
/** Raw values before a write (null = key was absent) and the values written, for a safe undo. */
export type Snapshot = { before: Record<string, string | null>; after: Record<string, string> }

function parse(raw: string | null): unknown {
  try {
    return raw === null ? null : JSON.parse(raw)
  } catch {
    return null
  }
}

/** New "inventory:items" value. Appended items get fresh ids so adding the same save twice can't clash. */
export function nextInventory(prevRaw: string | null, items: Item[], mode: 'add' | 'replace'): Item[] {
  const fresh = items.map((it) => ({ ...it, id: newId() }))
  const prev = parse(prevRaw)
  return mode === 'replace' || !Array.isArray(prev) ? fresh : [...(prev as Item[]), ...fresh]
}

/** New "bay:layout" value: the imported bay replaces the active bay; a missing or broken store becomes just this bay. */
/** The save's bays replace every bay in the app, so the Machine Bay mirrors the shop. */
export function nextBayStore(bays: Bay[], floor: BayItem[] = [], fixed: BayItem[] = []) {
  return normalizeStore({ bays, active: 0, floor, fixed })
}

export const MODULES_KEY = 'modules:owned'
export const SPARES_KEY = 'modules:spares'

/** Save modules as Modules-tab pieces; identical ones stack. */
export function toPieces(mods: SaveModule[]): Piece[] {
  const out: Piece[] = []
  for (const m of mods) {
    const p = { id: out.length + 1, kind: m.kind, name: m.name, cells: m.cells, count: 1, shape: 'normal' as const, traits: m.traits as Piece['traits'], stats: m.stats }
    const same = out.find((o) => JSON.stringify({ ...o, id: 0, count: 0, at: 0 }) === JSON.stringify({ ...p, id: 0, count: 0, at: 0 }))
    const at = m.placed.length ? [m.placed] : undefined
    if (same) {
      same.count++
      same.at = same.at && at ? [...same.at, ...at] : undefined
    } else out.push({ ...p, ...(at && { at }) })
  }
  return out
}

/** New "modules:owned" value: this machine's list becomes what is installed in it; other machines keep theirs. */
export function nextModules(prevRaw: string | null, machine: SaveMachine & { machineId: string }) {
  const prev = parse(prevRaw)
  const base = prev && typeof prev === 'object' && !Array.isArray(prev) ? (prev as Record<string, Piece[]>) : {}
  return { ...base, [machine.machineId]: toPieces(machine.modules) }
}

export const SHOP_KEY = 'modules:shop'
/** One machine of the shop, as the Modules tab's shop planner reads it. Pieces are one per module, with where they sit now. */
export type ShopMachine = { key: string; name: string; machineId: string | null; stage: 1 | 2 | 3; pieces: (Piece & { fixed?: boolean })[] }
export type Shop = { machines: ShopMachine[]; spares: Piece[] }

/** Every machine's modules and the spares, for planning the whole shop at once. */
export function toShop(machines: SaveMachine[], spares: SaveModule[]): Shop {
  const one = (m: SaveModule, i: number) => ({
    id: i + 1, kind: m.kind, name: m.name, cells: m.cells, count: 1, shape: 'normal' as const, traits: m.traits as Piece['traits'], stats: m.stats,
    ...(m.placed.length && { at: [m.placed] }), ...(!m.universal && { fixed: true }),
  })
  return {
    machines: machines.map((m, i) => ({ key: `${i}:${m.name}`, name: m.name, machineId: m.machineId, stage: m.stage, pieces: m.modules.map(one) })),
    spares: spares.map(one),
  }
}

/** Writes every value (JSON-encoded) and returns what undo needs. Throws if storage refuses (quota, private mode). */
export function write(storage: Store, values: Record<string, unknown>): Snapshot {
  const snap: Snapshot = { before: {}, after: {} }
  for (const key of Object.keys(values)) snap.before[key] = storage.getItem(key)
  try {
    for (const [key, v] of Object.entries(values)) {
      snap.after[key] = JSON.stringify(v)
      storage.setItem(key, snap.after[key])
    }
  } catch (err) {
    restore(storage, snap) // leave nothing half-written
    throw err
  }
  return snap
}

/** Restores the previous raw values. Skips (returns false) if any key changed since, so edits made in a tab are not lost. */
export function undo(storage: Store, snap: Snapshot): boolean {
  if (Object.entries(snap.after).some(([k, v]) => storage.getItem(k) !== v)) return false
  restore(storage, snap)
  return true
}

function restore(storage: Store, snap: Snapshot) {
  for (const [k, v] of Object.entries(snap.before)) {
    try {
      if (v === null) storage.removeItem(k)
      else storage.setItem(k, v)
    } catch {
      // storage unavailable: nothing more we can do
    }
  }
}

export function readSaveRecord(raw: string | null): SaveRecord | null {
  const r = parse(raw) as Partial<SaveRecord> | null
  return r && typeof r.fileName === 'string' && Number.isFinite(r.at) && Number.isFinite(r.items) && Number.isFinite(r.bays)
    ? (r as SaveRecord)
    : null
}
