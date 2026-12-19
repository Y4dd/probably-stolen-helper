// Reads a Probably Stolen save (Easy Save 3 .es3 text) into app inventory rows and Machine Bay layouts.
// Format notes: docs/save-file.md. Only mapped fields leave this module: never player or store names.
import { newId, type Item } from '../../features/inventory/inventory'
import { shapeCells, type Bay, type BayItem, type BayKind } from '../../features/bay/model'
import { MACHINES, TRAITS } from '../../features/modules/data'
import { statsNow } from '../../features/modules/shopPlan'
import { toShop } from './apply'

/** A machine module or node as the save stores it. Stats already include strength and the multiplying traits. */
export type SaveModule = {
  kind: string // module id from the Modules tab, 'node-small' / 'node-medium', or the game id for others
  name: string
  cells: [number, number][] // unrotated footprint
  placed: [number, number][] // cells inside its machine as installed (empty for spares)
  stats: { p: number; e: number; q: number }
  traits: string[] // Modules tab trait ids
  unknown: string[] // effect tags this helper doesn't know yet
  universal: boolean // false for machine-only modules (solvent recovery, DNA filter...), which can't move
}
export type SaveMachine = { name: string; machineId: string | null; stage: 1 | 2 | 3; modules: SaveModule[] }
/**
 * floor: PowerBlocs, Energy Cells and machines lying loose on the shop floor (not in a bay, crate or storage).
 * fixed: the vending machine and fountain, which draw power (cell or Current Converter) but never move into a bay.
 */
export type ParsedSave = { version: string; inventory: Item[]; bays: Bay[]; machines: SaveMachine[]; spareModules: SaveModule[]; floor: BayItem[]; fixed: BayItem[] }

export class SaveError extends Error {}

// Builds seen so far: "VERSION 100-Rev13" (docs/save-file.md). Later revisions of 100 are assumed to keep the layout.
const KNOWN_VERSION = /^VERSION 100-Rev\d+$/

// Inner grid sizes are not in the save. Expanded = 11 x 14 per CLAUDE.md (checked against a real save's contents).
// shortcut: the standard bay's 6 x 8 is from guides, not a save; check it once a save with one turns up
const BAY_SIZES: Record<string, [number, number]> = { machine_bay_ext: [11, 14], machine_bay: [6, 8] }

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

type Feature = { '<identifier>k__BackingField'?: string; valueInt?: number; valueFloat?: number; internalValueString?: string }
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
  _values?: Feature[]
}

const KINDS: Record<string, string> = {
  system_module_performance: 'performance',
  system_module_efficiancy: 'efficiency', // sic, the game's spelling
  system_module_quality: 'quality',
  system_module_overclock: 'overclock',
  system_module_eco: 'eco',
  system_module_fineness: 'refinement',
  system_module_corrupt: 'corrupted',
  node_small: 'node-small',
  node_medium: 'node-medium',
}
const TRAIT_TAGS: Record<string, string> = { overvolted: 'overcharged', support: 'support-node', 'learning-algorithm': 'learning' }
const value = (it: SaveItem, id: string) => it._values?.find((v) => v['<identifier>k__BackingField'] === id)

/** Reads one module item, or null if it isn't a machine module worth planning with. */
export function saveModule(it: SaveItem): SaveModule | null {
  const type = value(it, 'MODULE_TYPE')?.internalValueString
  if (!type || type === 'MODULE_TYPE_CHEM') return null
  const stat = (k: string) => Math.trunc(value(it, `BONUS_PERCENTAGE_${k}_INT`)?.valueInt ?? 0)
  const stats = { p: stat('PERFORMANCE'), e: stat('EFFICIENCY'), q: stat('QUALITY') }
  const kind = KINDS[it.identifier] ?? it.identifier
  const node = kind.startsWith('node')
  if (!node && !stats.p && !stats.e && !stats.q) return null // ruined or junk modules: no stats to plan with
  const w = Math.max(1, num(it.itemShape, 'width')), h = Math.max(1, num(it.itemShape, 'height'))
  const data = it.itemShape?.data
  const cells: [number, number][] = []
  for (let i = 0; i < w * h; i++) if (!Array.isArray(data) || data.length !== w * h || data[i]) cells.push([i % w, Math.floor(i / w)])
  const traits: string[] = [], unknown: string[] = []
  for (const v of it._values ?? []) {
    if (!/^MODULE_EFFECT\d+_TAG$/.test(v['<identifier>k__BackingField'] ?? '') || !v.internalValueString) continue
    const t = v.internalValueString.replace(/^(MODULE|NODE)_EFFECT_/, '').toLowerCase().replace(/_/g, '-')
    const id = TRAIT_TAGS[t] ?? t
    if (TRAIT_IDS.has(id)) traits.push(id)
    else unknown.push(v.internalValueString)
  }
  return { kind, name: it.name || it.identifier, cells, placed: [], stats, traits, unknown, universal: type === 'MODULE_TYPE_UNIVERSAL' }
}
const TRAIT_IDS = new Set(TRAITS.map((t) => t.id as string))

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

// Game tags -> inventory category, first match wins (tags read from a real save, Dec 2026). Anything else stays unsorted.
const CATEGORY_TAGS: [string, string[]][] = [
  ['Energy cells', ['ENERGY_CELL']],
  ['Seeds', ['SEED_ITEM_TAG', 'SEED']],
  ['Modules', ['MODULE_TAG']],
  ['Power', ['CURRENT_CONVERTER_TAG']],
  ['Machines', ['MACHINE']],
  ['Animals & fish', ['ANIMAL_ITEM_TAG', 'CAGE_TAG']],
  ['Storage', ['STORAGE', 'SUPPLY_CRATE', 'BACKPACK_TAG', 'HOPPER_INTAKE_TAG', 'HOPPER_OUTLET_TAG']],
  ['Tools', ['TOOL', 'LABELER_TAG', 'LABELER_BLUE']],
  ['Store & security', ['WEAPON', 'AMMUNITION', 'GUN_MOD', 'MUNITION', 'ACCESS_CARD']],
  ['Materials', ['MATERIAL', 'MATERIAL_TAG']], // before Chemicals: Kotton Fabric is a material that also filters
  ['Chemicals', ['CHEM_ITEM_TAG', 'LIQUID_CONTAINER_TAG', 'CHEMICAL_SUPPLIES', 'WATER_PURIFICATION_SUPPLY', 'FILTER', 'FARMING_SUPPLIES']],
  ['Misc', ['FOOD', 'MEDICAL', 'HOUSEHOLD_GOOD', 'LUXURY_ITEM', 'AMENITY_ITEM_TAG', 'DOCUMENT', 'CASSETTE_TAG', 'PRINTER_CHIP_TAG', 'DNA_DISK_TAG', 'PROGRESS_ITEM_TAG', 'SHOWCASE_SPECIAL_ITEM_TAG']],
]
export function category(it: Pick<SaveItem, '_keys'>): string {
  return CATEGORY_TAGS.find(([, tags]) => tags.some((t) => hasKey(it as SaveItem, t)))?.[0] ?? ''
}

/** A machine's installed modules, with the cells each sits on. */
function machineModules(it: SaveItem, byUuid: Map<string, SaveItem>): SaveModule[] {
  return (it.childItems ?? []).flatMap((u) => {
    const c = byUuid.get(u)
    const m = c && saveModule(c)
    if (!m) return []
    const w = Math.max(1, num(c.itemShape, 'width'))
    // shortcut: a flipped module is mirrored left to right before it turns; no save with a flipped module has been checked yet
    const cells = c.itemModifiedShape?.['<flipped>k__BackingField'] === true ? m.cells.map(([a, b]) => [w - 1 - a, b] as [number, number]) : m.cells
    const sh = { w, h: Math.max(1, num(c.itemShape, 'height')), cells, rot: ((4 - num(c.itemModifiedShape, 'orientation')) & 3) as BayItem['rot'] } // the save turns modules anticlockwise (checked: no overlaps in any bay)
    const x = num(c.itemModifiedShape, 'minX'), y = num(c.itemModifiedShape, 'minY')
    return [{ ...m, placed: shapeCells(sh).map(([a, b]) => [a + x, b + y] as [number, number]) }]
  })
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
  const mods = hasKey(it, 'MACHINE') ? machineModules(it, byUuid) : []
  if (mods.length) item.stats = statsNow(toShop([{ name: item.name, machineId: null, stage: 1, modules: mods }], []).machines[0])
  // what the machine draws a night, modules included, as the game saved it
  const need = value(it, 'machinery_drawn_power')?.valueInt
  // (the Module Programmer is a tool, not tagged MACHINE, yet draws 24 kJ from its cell like one)
  if (kind === 'target' && typeof need === 'number' && need > 0) item.need = need
  // A machine on a Current Converter stays 'other' (no battery to charge, no need counted); its draw and the
  // converter's credits per kJ are kept for the "swap the converter for a cell" suggestion.
  const conv = (it.childItems ?? []).map((u) => byUuid.get(u)).find((c) => hasKey(c, 'CURRENT_CONVERTER_TAG'))
  const rate = conv && value(conv, 'CURRENT_CONVERTER_RATE_FLOAT')?.valueFloat
  if (kind === 'other' && conv && typeof need === 'number' && need > 0) item.converter = { draw: need, rate: Math.round((rate ?? 1.5) * 100) / 100 }
  // Charge in its battery (a loose cell's own, or the cell installed in a machine) as of the save
  const cell = hasKey(it, 'ENERGY_CELL') ? it : (it.childItems ?? []).map((u) => byUuid.get(u)).find((c) => hasKey(c, 'ENERGY_CELL'))
  const energy = (id: string) => (cell ? value(cell, id)?.valueInt : undefined)
  const now = energy('power_source_item_energy'), max = energy('power_source_item_max_energy')
  if (kind === 'target' && typeof now === 'number' && typeof max === 'number' && max > 0) item.charge = { now: Math.max(0, Math.round(now)), max: Math.round(max) }
  // Mask is row-major, width x height (inferred from L-shaped module masks; no masked item was seen in a bay).
  const data = it.itemShape?.data
  if (Array.isArray(data) && data.length === w * h && data.includes(0)) {
    item.cells = []
    data.forEach((v, i) => v && item.cells!.push([i % w, Math.floor(i / w)]))
  }
  return item
}

// Modules a player owns: installed or stored in these, not for sale, sold or tutorial props.
const FIXTURES = new Set(['vendingMachineInvJSON', 'vendingFountainInvJSON'])
const MODULE_INVENTORIES = new Set(['mainInvJSON', 'backInvJSON', 'hirelingInvJSON'])
const NOT_OWNED = new Set(['dossier', 'tutorial_book'])

/** Several of the same kind get a number so a picker can tell them apart. */
const LEVELS = ['Low', 'Mid', 'High', 'Critical']
const figure = (v: unknown) => (typeof v === 'number' && v > 0 ? v : 0)

function number(list: { name: string }[]) {
  const total = new Map<string, number>()
  for (const b of list) total.set(b.name, (total.get(b.name) ?? 0) + 1)
  const seen = new Map<string, number>()
  for (const b of list) {
    if (total.get(b.name)! < 2) continue
    const n = (seen.get(b.name) ?? 0) + 1
    seen.set(b.name, n)
    b.name = `${b.name} ${n}`
  }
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

  // Commercial Grade PSU bought (store upgrade state 2, as for every other bought one): each PowerBloc side gives 4 kJ.
  // Checked on one save: its bay's charge figures match 4 kJ per side.
  const psu = (store.networkUpgrade as Record<string, { state?: unknown }> | undefined)?.COMMERCIAL_POWER?.state === 2
  const inventory = new Map<string, Item>()
  const bays: Bay[] = []
  const machines: SaveMachine[] = []
  const spareModules: SaveModule[] = []
  const floor: BayItem[] = []
  const fixed: BayItem[] = []
  const lists = Object.entries(INVENTORIES).flatMap(([field, label]) => {
    const raw = store[field]
    if (typeof raw !== 'string') return []
    try {
      return [{ field, label, items: (JSON.parse(raw) as { saveItems?: SaveItem[] }).saveItems ?? [] }]
    } catch {
      throw new SaveError("Part of this save couldn't be read. It may be damaged.")
    }
  })
  // One number per same-named machine, in save order, shared by every tab (lib/partNo): the Bay, Modules and Inventory's
  // "Where" all call the same purifier "Water Purifier 2", and it keeps that number wherever auto-arrange moves it.
  const owned = lists.flatMap(({ items }) => {
    const kids = new Set(items.flatMap((it) => it.childItems ?? []))
    return items.filter((it) => kids.has(it.uuid) && hasKey(it, 'MACHINE') && it.identifier !== 'powerblock')
  })
  const machineNo = new Map<string, number>()
  for (const it of owned) {
    const same = owned.filter((o) => (o.name || o.identifier) === (it.name || it.identifier))
    if (same.length > 1) machineNo.set(it.uuid, same.indexOf(it) + 1)
  }
  const withNo = (b: BayItem): BayItem => (machineNo.has(b.uid) ? { ...b, no: machineNo.get(b.uid) } : b)
  const numbered = (it: SaveItem) => (it.name || it.identifier) + (machineNo.has(it.uuid) ? ` ${machineNo.get(it.uuid)}` : '')

  for (const { field, label, items } of lists) {
    const byUuid = new Map(items.map((it) => [it.uuid, it]))
    const parent = new Map<string, SaveItem>()
    for (const it of items) for (const u of it.childItems ?? []) parent.set(u, it)
    // places with the same name (two Expanded bays, three purifiers) get numbers, in the order the bays are numbered
    const places = items.filter((it) => parent.has(it.uuid) && !machineNo.has(it.uuid) && (it.childItems?.length || it.identifier.startsWith('machine_bay'))).map((it) => ({ uuid: it.uuid, name: it.name || it.identifier }))
    number(places)
    const placeName = new Map(places.map((c) => [c.uuid, c.name]))
    for (const it of items) if (machineNo.has(it.uuid)) placeName.set(it.uuid, numbered(it))

    for (const it of items) {
      const p = parent.get(it.uuid)
      if (!p) continue // inventory root bag, not a real item
      if (MODULE_INVENTORIES.has(field)) {
        if (hasKey(it, 'MACHINE')) {
          const mods = machineModules(it, byUuid)
          const name = it.name || it.identifier
          const kits = Math.min(2, Math.max(0, value(it, 'MODULE_UPGRADE_STAGE_INT')?.valueInt ?? 0)) // expansion kits fitted
          if (mods.length) machines.push({ name: numbered(it), stage: (kits + 1) as 1 | 2 | 3, machineId: MACHINES.find((m) => m.name.toLowerCase() === name.toLowerCase().replace(/^old /, ''))?.id ?? null, modules: mods })
        } else if (!hasKey(p, 'MACHINE') && !NOT_OWNED.has(p.identifier)) {
          const m = saveModule(it)
          // machine-only modules (DNA filter, solvent recovery...) can't go in another machine, so only universal ones are spares
          if (m?.universal) spareModules.push(m)
        }
      }
      // on the shop floor itself: its parent is the inventory root. Storage (bays, crates, the coordinator) stays out.
      if (field === 'mainInvJSON' && !parent.has(p.uuid) && !it._keys?.some((k) => /STORAGE|CONTAINER/.test(typeof k === 'string' ? k : (k as Feature)?.['<identifier>k__BackingField'] ?? '')))
        if (it.identifier === 'powerblock' || hasKey(it, 'ENERGY_CELL') || hasKey(it, 'MACHINE')) floor.push({ ...withNo(bayItem(it, byUuid)), x: 0, y: 0, rot: 0 })
      if (FIXTURES.has(field) && !parent.has(p.uuid) && hasKey(it, 'MACHINE')) fixed.push({ ...bayItem(it, byUuid), x: 0, y: 0, rot: 0 })
      const location = parent.has(p.uuid) ? placeName.get(p.uuid)! : label
      const name = it.name || it.identifier
      // what the save marks on the item itself. Levels 1-4 are Low, Mid, High, Critical; the markups are the save's own
      // contrabandMarkup* figures (35/70/100/150 in save_2, matching the guides). Heat is STOLEN_VALUE_INT, which guides
      // describe as the % chance an inspection finds the item when it isn't hidden or locked away.
      const level = value(it, 'CONTRABAND_LEVEL')?.valueInt ?? 0
      const tier = LEVELS[level - 1]
      const markup = tier && figure(store[`contrabandMarkup${tier === 'Critical' ? 'Critial' : tier}`])
      const heat = value(it, 'STOLEN_VALUE_INT')?.valueInt
      const flags = [
        hasKey(it, 'CONTRABAND') ? `Contraband${tier ? `: ${tier}${markup ? `, sells +${markup}%` : ''}` : ''}` : hasKey(it, 'RESTRICTED_1') ? 'Restricted' : '',
        hasKey(it, 'STOLEN_TAG') ? `Stolen${heat ? `, heat ${heat}` : ''}` : '',
      ].filter(Boolean)
      const key = `${it.identifier}\n${name}\n${location}\n${flags}`
      const row = inventory.get(key)
      const count = Math.max(1, Math.round(it.unitCount ?? 1))
      if (row) {
        // same item, different condition: keep the row's worth as the average, so the total stays right
        row.unitValue = Math.round((row.unitValue * row.quantity + Math.max(0, it.unitValue ?? 0) * count) / (row.quantity + count))
        row.quantity += count
      } else
        inventory.set(key, {
          id: newId(),
          name,
          category: category(it),
          quantity: count,
          unitCost: 0,
          unitValue: Math.max(0, it.unitValue ?? 0), // unverified: which save value is the shop price
          location,
          notes: [`Game id: ${it.identifier}`, ...flags].join(' · '),
        })

      if (it.identifier.startsWith('machine_bay')) {
        const bayItems = (it.childItems ?? []).flatMap((u) => {
          const c = byUuid.get(u)
          return c ? [withNo(bayItem(c, byUuid))] : []
        })
        const extent = (axis: 'w' | 'h') =>
          Math.max(1, ...bayItems.map((b) => (axis === 'w' ? b.x : b.y) + footprint(b)[axis]))
        const [w, h] = BAY_SIZES[it.identifier] ?? [extent('w'), extent('h')]
        bays.push({ name, w, h, items: bayItems, ...(psu && { psu }) })
      }
    }
  }
  number(bays)
  return { version, inventory: [...inventory.values()], bays, machines, spareModules, floor, fixed }
}
