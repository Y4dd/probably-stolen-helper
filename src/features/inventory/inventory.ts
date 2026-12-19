// Inventory model plus pure helpers: validation, JSON/CSV import and export, totals, filter and sort.

export interface Item {
  id: string
  name: string
  category: string
  quantity: number
  unitCost: number // what you paid per unit
  unitValue: number // estimated value per unit
  location: string
  notes: string
}

export type ItemInput = Omit<Item, 'id'>

// Starter labels: the game's own categories (from the reference, which suggestions carry) plus the ones the app
// assigns itself (save import: Machines, Seeds, Energy cells; recipes: Chemicals; catalog: Tools, Misc).
// Every one has a fixed colour in CATEGORY_COLORS. The user edits this list in the UI.
export const DEFAULT_CATEGORIES = [
  'Power', 'Production', 'Water, wine & chemistry', 'Plants & genetics', 'Animals & fish', 'Store & security', 'Storage',
  'Salvage', 'Materials', 'Machines', 'Energy cells', 'Chemicals', 'Seeds', 'Tools', 'Misc',
]
// "Machine Bay" is the in-game container named in CLAUDE.md; the rest are plain descriptions.
export const DEFAULT_LOCATIONS = ['Shop floor', 'Storage', 'Machine Bay']

export const FIELDS = ['name', 'category', 'quantity', 'unitCost', 'unitValue', 'location', 'notes'] as const

export const newId = () => crypto.randomUUID()

function toNumber(v: unknown): number {
  if (typeof v === 'number') return v
  if (typeof v === 'string' && v.trim() !== '') return Number(v.trim())
  return NaN
}

// Returns a clean item or a list of problems. Used by the form and by every import row.
export function validateItem(raw: unknown): { item: ItemInput } | { errors: string[] } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return { errors: ['not an object'] }
  const r = raw as Record<string, unknown>
  const errors: string[] = []
  const str = (k: string) => (r[k] === undefined || r[k] === null ? '' : String(r[k]).trim())
  const name = str('name')
  if (!name) errors.push('name is required')
  const quantity = toNumber(r.quantity)
  if (!Number.isInteger(quantity) || quantity < 0) errors.push('quantity must be a whole number 0 or more')
  const num = (k: string, label: string) => {
    // Blank money fields mean 0, so a quick entry only needs a name and quantity.
    const n = str(k) === '' ? 0 : toNumber(r[k])
    if (!Number.isFinite(n) || n < 0) errors.push(`${label} must be a number 0 or more`)
    return n
  }
  const unitCost = num('unitCost', 'unit cost')
  const unitValue = num('unitValue', 'estimated value')
  if (errors.length) return { errors }
  return {
    item: { name, category: str('category'), quantity, unitCost, unitValue, location: str('location'), notes: str('notes') },
  }
}

export type ImportResult = { items: ItemInput[] } | { error: string }

function collect(rows: unknown[], rowLabel: (i: number) => string): ImportResult {
  const items: ItemInput[] = []
  const problems: string[] = []
  rows.forEach((row, i) => {
    const res = validateItem(row)
    if ('errors' in res) problems.push(`${rowLabel(i)}: ${res.errors.join(', ')}`)
    else items.push(res.item)
  })
  if (problems.length) return { error: `Import rejected, nothing was changed.\n${problems.join('\n')}` }
  if (!items.length) return { error: 'Import rejected: the file has no items.' }
  return { items }
}

export function toJson(items: Item[]): string {
  return JSON.stringify(items.map(({ id: _id, ...rest }) => rest), null, 2)
}

export function parseJson(text: string): ImportResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { error: 'Import rejected: the file is not valid JSON.' }
  }
  if (!Array.isArray(data)) return { error: 'Import rejected: expected a JSON array of items.' }
  return collect(data, (i) => `Item ${i + 1}`)
}

function csvCell(v: string | number): string {
  const s = String(v)
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}

export function toCsv(items: Item[]): string {
  const lines = [FIELDS.join(',')]
  for (const it of items) lines.push(FIELDS.map((f) => csvCell(it[f])).join(','))
  return lines.join('\r\n') + '\r\n'
}

// RFC 4180 style: quoted fields may hold commas, quotes ("") and newlines.
export function splitCsv(text: string): string[][] | null {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') {
      row.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += c
  }
  if (quoted) return null // unclosed quote: refuse rather than fold later rows into one cell
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export function parseCsv(text: string): ImportResult {
  const rows = splitCsv(text.replace(/^﻿/, ''))
  if (!rows) return { error: 'Import rejected: a quoted field is never closed (unmatched ").' }
  if (!rows.length) return { error: 'Import rejected: the file is empty.' }
  const header = rows[0].map((h) => h.trim())
  const missing = ['name', 'quantity'].filter((f) => !header.includes(f))
  if (missing.length) return { error: `Import rejected: header row is missing ${missing.join(', ')}. Expected: ${FIELDS.join(',')}` }
  const objects = rows.slice(1).map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])))
  // Row numbers match the line in a spreadsheet (header is row 1).
  return collect(objects, (i) => `Row ${i + 2}`)
}

export function totals(items: Item[]) {
  let count = 0
  let cost = 0
  let value = 0
  for (const it of items) {
    count += it.quantity
    cost += it.quantity * it.unitCost
    value += it.quantity * it.unitValue
  }
  return { lines: items.length, count, cost, value, profit: value - cost }
}

export type SortKey = 'name' | 'category' | 'quantity' | 'unitCost' | 'unitValue' | 'location' | 'profit'

const sortValue = (it: Item, key: SortKey) => (key === 'profit' ? it.quantity * (it.unitValue - it.unitCost) : it[key])

export function filterAndSort(items: Item[], query: string, category: string, key: SortKey, asc: boolean): Item[] {
  const q = query.trim().toLowerCase()
  const out = items.filter(
    (it) =>
      (!category || it.category === category) &&
      (!q || [it.name, it.category, it.location, it.notes].some((s) => s.toLowerCase().includes(q))),
  )
  out.sort((a, b) => {
    const x = sortValue(a, key)
    const y = sortValue(b, key)
    const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))
    return asc ? d : -d
  })
  return out
}

// Name other features use for this type; same shape as Item.
export type InventoryItem = Item

// Adding a name that is already listed tops up that line instead of making a duplicate. With a location given,
// only a line in that location counts; without one (the add box has none) the first line of that name does.
// A cost or value given with the new entry replaces the old one; blank (0) keeps it.
export function addOrMerge(items: Item[], input: ItemInput, id: string): { items: Item[]; item: Item; merged: boolean } {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
  const old = items.find((it) => same(it.name, input.name) && (!input.location.trim() || same(it.location, input.location)))
  if (!old) {
    const item = { ...input, id }
    return { items: [...items, item], item, merged: false }
  }
  const item = {
    ...old,
    quantity: old.quantity + input.quantity,
    unitCost: input.unitCost || old.unitCost,
    unitValue: input.unitValue || old.unitValue,
    category: old.category || input.category,
  }
  return { items: items.map((it) => (it === old ? item : it)), item, merged: true }
}

// Money columns show once any line has a cost or value, unless the player chose with the "Track money" box
// (stored as true/false; null means they never touched it).
export const showMoney = (choice: boolean | null, items: Item[]) =>
  choice ?? items.some((it) => it.unitCost > 0 || it.unitValue > 0)

// One bright fill per category (dark --ink text on top, 5:1 or better), so the same kind of thing looks the same
// everywhere. Pure green is left out: green means "good". Picked to be far apart in OKLab (tested).
export const CATEGORY_COLORS: Record<string, string> = {
  power: '#4fd8c8', // teal, the PowerBloc's glass
  production: '#62a8ff', // blue
  'water, wine & chemistry': '#b49cff', // lavender
  'plants & genetics': '#d9c84a', // mustard
  'animals & fish': '#ff8a65', // coral
  'store & security': '#e58fe0', // orchid
  storage: '#8f9bff', // periwinkle
  salvage: '#e0a77a', // tan
  materials: '#a89070', // bronze: ore, ingots, filament
  'energy cells': '#ffad4a', // battery orange, as in the Bay
  machines: '#3d86ff', // deep blue
  chemicals: '#ff5fa2', // hot pink
  seeds: '#f5f07a', // lemon
  tools: '#7fe3ff', // ice blue
  misc: '#aeb8c2', // steel
}
// Only categories the player makes hash into these; none is the --accent teal.
export const USER_HUES = ['#f5a3a3', '#e8ecf0', '#ffc9f0']

// Blank category gets null (drawn as an outline). Anything else not fixed hashes to a stable hue.
export function categoryColor(category: string): string | null {
  const c = category.trim().toLowerCase()
  if (!c) return null
  if (CATEGORY_COLORS[c]) return CATEGORY_COLORS[c]
  let h = 0
  for (const ch of c) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return USER_HUES[h % USER_HUES.length]
}

// How full storage is against the player's own limit: ok below 75%, warn from 75%, danger from 90% (or over).
export function fillTone(used: number, limit: number | null): 'ok' | 'warn' | 'danger' | null {
  if (!limit || limit <= 0) return null
  const r = used / limit
  return r >= 0.9 ? 'danger' : r >= 0.75 ? 'warn' : 'ok'
}

// Item counts per category, biggest first, for the coloured usage bar and the category filters.
export function byCategory(items: Item[]): { category: string; count: number; lines: number }[] {
  const m = new Map<string, { category: string; count: number; lines: number }>()
  for (const it of items) {
    const row = m.get(it.category) ?? { category: it.category, count: 0, lines: 0 }
    row.count += it.quantity
    row.lines++
    m.set(it.category, row)
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}
