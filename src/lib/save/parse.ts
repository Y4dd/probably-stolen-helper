// Reads a Probably Stolen save (Easy Save 3 .es3 text) into app inventory rows and Machine Bay layouts.
// Format notes: docs/save-file.md. Only mapped fields leave this module: never player or store names.
import { newId, type Item } from '../../features/inventory/inventory'
import type { Bay, BayItem, BayKind } from '../../features/bay/model'

export type ParsedSave = { version: string; inventory: Item[]; bays: Bay[] }

export class SaveError extends Error {}

// Builds seen so far: "VERSION 100-Rev13" (docs/save-file.md). Later revisions of 100 are assumed to keep the layout.
const KNOWN_VERSION = /^VERSION 100-Rev\d+$/

// Inner grid sizes are not in the save. Expanded = 11 x 14 per CLAUDE.md (checked against a real save's contents).
// The standard bay's size is unverified, so it falls back to the extent of its contents.
const BAY_SIZES: Record<string, [number, number]> = { machine_bay_ext: [11, 14] }

// Inventories that hold things the player owns; sold, trash, hidden and the tutorial dossier are left out.
const INVENTORIES: Record<string, string> = {
  mainInvJSON: 'Shop floor',
  backInvJSON: 'Back room',
  showcaseInvJSON: 'Showcase',
  cassettePlayerInvJSON: 'Cassette player',
  hirelingInvJSON: 'Hireling',
  vendingMachineInvJSON: 'Vending machine',
  vendingFountainInvJSON: 'Vending fountain',
}

type Feature = { '<identifier>k__BackingField'?: string }
type Shape = Record<string, unknown> & { data?: number[] }
type SaveItem = {
  identifier: string
  name?: string
  uuid: string
  unitCount?: number
  unitValue?: number
  itemShape?: Shape
  itemModifiedShape?: Shape
  childItems?: string[]
  _keys?: unknown[]
}

// ES3 writes non-string dictionary keys bare ({12:...}). Quote them, leaving string contents untouched.
export function quoteBareKeys(text: string): string {
  let out = ''
  let inString = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    out += c
    if (inString) {
      if (c === '\\') out += text[++i] ?? ''
      else if (c === '"') inString = false
    } else if (c === '"') inString = true
    else if (c === '{' || c === ',') {
      const m = /^(\s*)(-?\d+)(\s*:)/.exec(text.slice(i + 1, i + 64))
      if (m) {
        out += `${m[1]}"${m[2]}"${m[3]}`
        i += m[0].length
      }
    }
  }
  return out
}

const num = (shape: Shape | undefined, field: string) => {
  const v = shape?.[`<${field}>k__BackingField`]
  return typeof v === 'number' ? v : 0
}
const hasKey = (it: SaveItem | undefined, key: string) =>
  !!it?._keys?.some((k) => (typeof k === 'string' ? k : (k as Feature)?.['<identifier>k__BackingField']) === key)

function category(it: SaveItem): string {
  if (hasKey(it, 'ENERGY_CELL')) return 'Energy cells'
  if (hasKey(it, 'SEED_ITEM_TAG')) return 'Seeds'
  if (hasKey(it, 'MACHINE')) return 'Machines'
  return ''
}

function bayItem(it: SaveItem, byUuid: Map<string, SaveItem>): BayItem {
  const w = Math.max(1, num(it.itemShape, 'width'))
  const h = Math.max(1, num(it.itemShape, 'height'))
  // Current converters carry energy fields but no ENERGY_CELL key, so they stay 'other' (not charged by PowerBlocs).
  const hasCell = (it.childItems ?? []).some((u) => hasKey(byUuid.get(u), 'ENERGY_CELL'))
  const kind: BayKind =
    it.identifier === 'powerblock' ? 'bloc' : hasKey(it, 'ENERGY_CELL') || hasCell ? 'target' : 'other'
  const item: BayItem = {
    uid: it.uuid,
    catalogId: it.identifier,
    name: it.name || it.identifier,
    w,
    h,
    x: num(it.itemModifiedShape, 'minX'),
    y: num(it.itemModifiedShape, 'minY'),
    rot: (num(it.itemModifiedShape, 'orientation') & 3) as BayItem['rot'],
    kind,
  }
  // Mask is row-major, width x height (inferred from L-shaped module masks; no masked item was seen in a bay).
  const data = it.itemShape?.data
  if (Array.isArray(data) && data.length === w * h && data.includes(0)) {
    item.cells = []
    data.forEach((v, i) => v && item.cells!.push([i % w, Math.floor(i / w)]))
  }
  return item
}

export const footprint = (it: BayItem) => (it.rot % 2 ? { w: it.h, h: it.w } : { w: it.w, h: it.h })

export function parseSave(text: string): ParsedSave {
  const trimmed = text.trimStart()
  if (!trimmed.startsWith('{')) {
    throw new SaveError("This doesn't look like a Probably Stolen save. Pick a file named like save_0.es3.")
  }
  let root: { playerStore?: { value?: Record<string, unknown> } }
  try {
    root = JSON.parse(quoteBareKeys(trimmed))
  } catch {
    throw new SaveError("This file couldn't be read. It may be damaged or not a Probably Stolen save.")
  }
  const store = root?.playerStore?.value
  if (!store || typeof store !== 'object') {
    throw new SaveError('This file has no shop data. Pick a slot save like save_0.es3, not saves_index.es3 or SaveFile.es3.')
  }
  const version = typeof store.saveVersion === 'string' ? store.saveVersion : ''
  if (!KNOWN_VERSION.test(version)) {
    throw new SaveError(
      `This save comes from a game version this helper doesn't know yet (${version || 'no version'}), so it wasn't imported.`,
    )
  }

  const inventory = new Map<string, Item>()
  const bays: Bay[] = []
  for (const [field, label] of Object.entries(INVENTORIES)) {
    const raw = store[field]
    if (typeof raw !== 'string') continue
    let items: SaveItem[]
    try {
      items = (JSON.parse(raw) as { saveItems?: SaveItem[] }).saveItems ?? []
    } catch {
      throw new SaveError("Part of this save couldn't be read. It may be damaged.")
    }
    const byUuid = new Map(items.map((it) => [it.uuid, it]))
    const parent = new Map<string, SaveItem>()
    for (const it of items) for (const u of it.childItems ?? []) parent.set(u, it)

    for (const it of items) {
      const p = parent.get(it.uuid)
      if (!p) continue // inventory root bag, not a real item
      const location = parent.has(p.uuid) ? p.name || p.identifier : label
      const name = it.name || it.identifier
      const key = `${it.identifier}\n${name}\n${location}`
      const row = inventory.get(key)
      const count = Math.max(1, Math.round(it.unitCount ?? 1))
      if (row) row.quantity += count
      else
        inventory.set(key, {
          id: newId(),
          name,
          category: category(it),
          quantity: count,
          unitCost: 0,
          unitValue: Math.max(0, it.unitValue ?? 0), // unverified: which save value is the shop price
          location,
          notes: `Game id: ${it.identifier}`,
        })

      if (it.identifier.startsWith('machine_bay')) {
        const bayItems = (it.childItems ?? []).flatMap((u) => {
          const c = byUuid.get(u)
          return c ? [bayItem(c, byUuid)] : []
        })
        const extent = (axis: 'w' | 'h') =>
          Math.max(1, ...bayItems.map((b) => (axis === 'w' ? b.x : b.y) + footprint(b)[axis]))
        const [w, h] = BAY_SIZES[it.identifier] ?? [extent('w'), extent('h')]
        bays.push({ name, w, h, items: bayItems })
      }
    }
  }
  // Several bays of the same kind get a number so the picker can tell them apart.
  const total = new Map<string, number>()
  for (const b of bays) total.set(b.name, (total.get(b.name) ?? 0) + 1)
  const seen = new Map<string, number>()
  for (const b of bays) {
    if (total.get(b.name)! < 2) continue
    const n = (seen.get(b.name) ?? 0) + 1
    seen.set(b.name, n)
    b.name = `${b.name} ${n}`
  }
  return { version, inventory: [...inventory.values()], bays }
}
