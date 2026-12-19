import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Icon } from '../../lib/Icon'
import { useWide } from '../../lib/useWide'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { openSaveLoader } from '../../lib/save/open'
import { jumpTo } from '../../lib/jump'
import { MODULES } from '../modules/data'
import { KIND_NAME } from '../modules/helpers'
import { CATALOG, enterPick, findCatalogItem, searchCatalog } from './catalog'
import {
  addOrMerge,
  byCategory,
  categoryColor,
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATIONS,
  fillTone,
  filterAndSort,
  newId,
  parseCsv,
  parseJson,
  showMoney,
  toCsv,
  toJson,
  totals,
  validateItem,
  type Item,
  type SortKey,
} from './inventory'
import './inventory.css'

const ADD_ID = 'inventory-add-name'
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

// Shown, never stored: an item with no category takes the one the game's data gives its exact name (the catalog, then
// the Modules tab's module names). No guessing from words in a name; whatever doesn't match stays "Not sorted".
const MODULE_NAMES = new Set([...MODULES.map((m) => m.name), ...['node', 'node-small', 'node-medium'].map(KIND_NAME)].map((n) => n.toLowerCase()))
const gameCategory = (name: string) => findCatalogItem(CATALOG, name)?.category ?? (MODULE_NAMES.has(name.trim().toLowerCase()) ? 'Modules' : '')
const catName = (c: string) => c || 'Not sorted'
const MARKS = ['Contraband', 'Restricted', 'Stolen']
// the save import writes these marks into notes (lib/save/parse.ts); a group shows any its places carry
const Marks = ({ items }: { items: Item[] }) => MARKS.filter((m) => items.some((it) => it.notes.includes(m)))
  .map((m) => {
    // the notes' own detail ("Contraband: Mid, sells +70%", "Stolen, heat 28"), each place's once
    const said = [...new Set(items.map((it) => it.notes.split(' · ').find((p) => p.startsWith(m))))]
    const title = said.includes(undefined) ? `The save marks some of it ${m.toLowerCase()}` : said.join('; ')
    return <span key={m} className="sticker tone-warn" title={title}>{m}</span>
  })

// One spelling per place: "Vending fountain" and "Vending Fountain" are one place, shown as the spelling most lines use.
function placeSpelling(items: Item[]): (loc: string) => string {
  const seen = new Map<string, Map<string, number>>()
  for (const it of items) {
    const loc = it.location.trim()
    if (!loc) continue
    const m = seen.get(loc.toLowerCase()) ?? new Map<string, number>()
    m.set(loc, (m.get(loc) ?? 0) + 1)
    seen.set(loc.toLowerCase(), m)
  }
  const best = new Map([...seen].map(([k, m]) => [k, [...m].reduce((a, b) => (b[1] > a[1] ? b : a))[0]]))
  return (loc) => best.get(loc.trim().toLowerCase()) ?? loc
}


const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'Item' },
  { key: 'quantity', label: 'Qty', numeric: true },
  { key: 'unitValue', label: 'Worth', numeric: true },
  { key: 'location', label: 'Where' },
]

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

// a coloured filter chip: fills with its category colour and Ink text when pressed (shared .chip)
const chipStyle = (category: string) => {
  const c = categoryColor(category)
  return c ? ({ '--chip': c, '--chip-ink': 'var(--ink)' } as CSSProperties) : undefined
}

const catStyle = (category: string) => {
  const c = categoryColor(category)
  return c ? ({ '--cat': c } as CSSProperties) : undefined
}

const swatchStyle = (category: string) => {
  const c = categoryColor(category)
  return c ? ({ '--swatch': c } as CSSProperties) : undefined
}

// a changed count tints its cell for a moment (shared .flash, colour only, so it stays under reduced motion)
const flash = (el: Element) => {
  const td = el.closest('td')
  if (!td) return
  td.classList.remove('flash')
  void td.offsetWidth // restart the animation
  td.classList.add('flash')
}

// Not known: a muted dash, never a blank cell
const Unknown = () => <span className="muted" title="Not known">—</span>

// Category as a swatch and its word, quiet enough for dense rows. Blank shows nothing.
function CatTag({ category }: { category: string }) {
  if (!category) return null
  return <span className="inv-cat"><span className="swatch" style={swatchStyle(category)} aria-hidden="true" />{category}</span>
}

// The phone's second line under a name: "{place} · {category}", the category as words beside its swatch.
// Hidden from 641px, where the Where column and the tag beside the name say the same.
function Sub({ parts, category }: { parts: (string | false | undefined)[]; category?: string }) {
  const text = parts.filter(Boolean).join(' · ')
  if (!text && !category) return null
  return (
    <span className="inv-sub">
      {/* the category's swatch is the separator, so a wrapped line never ends in a stray dot */}
      {text && <span>{text}<span className="visually-hidden">,</span></span>}
      {category && <span className="inv-sub-cat"><span className="swatch" style={swatchStyle(category)} aria-hidden="true" />{category}</span>}
    </span>
  )
}

// The part of a name the find field matched (shared mark).
function Hit({ text, q }: { text: string; q: string }) {
  const i = q.length > 1 ? text.toLowerCase().indexOf(q) : -1 // one letter matches everywhere: marking it is noise
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
}

// Money figure; zero shows a muted dash so empty totals don't look like good news.
function Money({ n, signed }: { n: number; signed?: boolean }) {
  if (!n) return <Unknown />
  return <span className={signed ? (n < 0 ? 'inv-neg' : 'inv-pos') : undefined}>{money(n)}</span>
}

// The one primary action: type a game item, press Enter. See enterPick for which suggestion Enter takes.
// Prices stay behind a link until asked for, the same with an empty list or a full one.
function AddBox({ onAdd, onPrices, seed, unlit }: {
  seed: { text: string } | null // a name handed over from the find field
  unlit: boolean // while storage is empty, the empty state's "Load my save" is the lit button
  onAdd: (raw: Record<string, string>) => string | null
  onPrices: () => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [qty, setQty] = useState('1')
  const [cost, setCost] = useState('')
  const [value, setValue] = useState('')
  const [prices, setPrices] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [arrowed, setArrowed] = useState(false)
  const [error, setError] = useState('')
  const matches = open ? searchCatalog(CATALOG, text) : []
  const pickIndex = enterPick(matches, text, active, arrowed)
  const hit = pickIndex >= 0 ? matches[pickIndex] : undefined
  const known = findCatalogItem(CATALOG, text)

  useEffect(() => {
    if (!seed) return
    setText(seed.text)
    setOpen(true)
    setActive(0)
    setArrowed(false)
    document.getElementById(ADD_ID)?.focus()
  }, [seed])

  function pick(name: string) {
    setText(name)
    setOpen(false)
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) return setOpen(true)
      const n = matches.length
      if (!n) return
      // the first press lands on the top hit; later presses move
      setActive((i) => (!arrowed ? (e.key === 'ArrowDown' ? 0 : n - 1) : e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1))
      setArrowed(true)
    } else if (e.key === 'Escape') setOpen(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const name = hit ? hit.name : text
    const err = onAdd({ name, category: findCatalogItem(CATALOG, name)?.category ?? '', quantity: qty,
      unitCost: prices ? cost : '', unitValue: prices ? value : '' })
    setError(err ?? '')
    if (err) return
    setText('')
    setQty('1')
    setCost('')
    setValue('')
    setOpen(false)
  }

  const hint = hit ? <>Enter adds <strong>{hit.name}</strong>. Esc adds what you typed.</>
    : matches.length ? 'Enter adds what you typed. Arrow down to pick a game item.'
      : text.trim() ? (known ? `Game item, ${known.category}.` : 'Not in the game list: it is added as typed.')
        : 'Suggestions come from the game items as you type.'

  return (
    <form onSubmit={submit} className={`inv-add${prices ? ' has-money' : ''}`} aria-label="Add item">
      <div className="field inv-add-item">
        <label htmlFor={ADD_ID}>Item</label>
        <div className="inv-combo">
          <input
            id={ADD_ID}
            role="combobox"
            aria-expanded={matches.length > 0}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={hit ? `${id}-opt-${pickIndex}` : undefined}
            aria-describedby={`${id}-hint`}
            autoComplete="off"
            placeholder="e.g. PowerBloc"
            value={text}
            onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); setArrowed(false) }}
            onKeyDown={onKey}
            onBlur={() => setOpen(false)}
          />
          <ul id={`${id}-list`} role="listbox" aria-label="Game items" className="inv-suggest" hidden={!matches.length}>
            {matches.map((m, i) => (
              <li key={m.name} id={`${id}-opt-${i}`} role="option" aria-selected={i === pickIndex}
                onMouseDown={(e) => { e.preventDefault(); pick(m.name) }}>
                <span className="inv-suggest-name">{m.name}</span> <CatTag category={m.category} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      <label className="field inv-add-qty"><span>Qty</span>
        <input type="number" min="0" step="1" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      {prices && (
        <div className="inv-add-money">
          <label className="field"><span>Paid each</span>
            <input autoFocus type="number" placeholder="optional" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
          <label className="field"><span>Worth each</span>
            <input type="number" placeholder="optional" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} /></label>
        </div>
      )}
      <button type="submit" className={`inv-add-btn${unlit ? ' unlit' : ''}`}>Add</button>
      <p id={`${id}-hint`} className="fine inv-add-hint" aria-live="polite">{hint}</p>
      {!prices && (
        <button type="button" className="link fine inv-add-more"
          onMouseDown={(e) => e.preventDefault()} // keeps the item field focused, so the phone form stays open
          onClick={() => { setPrices(true); onPrices() }}>
          Add what you paid and what it's worth
        </button>
      )}
      {error && <p role="alert" className="inv-error inv-add-more">{error}</p>}
    </form>
  )
}

// Shows a value as text; click (or Enter) to edit, Enter or leaving the box saves, Escape cancels.
function EditCell({ value, label, numeric, list, empty, onSave }: {
  value: string | number
  label: string
  numeric?: boolean
  list?: string
  empty?: ReactNode // what an empty value shows; a muted "—" by default
  onSave: (v: string) => string | null
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const closing = useRef(false) // the input's blur after Enter/Escape unmounts it must not save again
  if (draft === null) {
    return (
      <button type="button" className="inv-cell" aria-label={`${label}: ${value === '' ? 'not set' : value}. Edit`}
        onClick={() => { closing.current = false; setDraft(String(value)); setError('') }}>
        {value === '' ? (empty ?? <Unknown />) : numeric ? money(Number(value)) : value}
      </button>
    )
  }
  const save = () => {
    if (closing.current) return
    const err = draft === String(value) ? null : onSave(draft)
    if (err) setError(err)
    else {
      closing.current = true
      setDraft(null)
    }
  }
  return (
    <>
      <input autoFocus aria-label={label} className="inv-cell-input" list={list}
        type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined} step={numeric ? 'any' : undefined}
        value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          else if (e.key === 'Escape') {
            closing.current = true
            setDraft(null)
          }
        }} />
      {error && <span role="alert" className="inv-error">{error}</span>}
    </>
  )
}

export default function Inventory() {
  const [items, setItems] = useLocalStorage<Item[]>('inventory:items', [])
  const [categories, setCategories] = useLocalStorage<string[]>('inventory:categories', DEFAULT_CATEGORIES)
  // The player's own limit on how many items they want to hold; the game's real storage sizes aren't sourced.
  const [limit, setLimit] = useLocalStorage<number | null>('inventory:capacity', null)
  const [query, setQuery] = useState('')
  const [catFilter, setCatFilter] = useState<string | null>(null)
  const [placeFilter, setPlaceFilter] = useState<string | null>(null)
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true })
  const [open, setOpen] = useState<string | null>(null)
  const [grouping, setGrouping] = useLocalStorage<boolean>('inventory:group', true)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const [undo, setUndo] = useState<{ text: string; prev: Item[]; focus: boolean } | null>(null)
  const [replaceOnImport, setReplaceOnImport] = useState(false)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [newCategory, setNewCategory] = useState('')
  const [addSeed, setAddSeed] = useState<{ text: string } | null>(null)
  const findRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLTableSectionElement>(null)
  const undoRef = useRef<HTMLButtonElement>(null)
  const wide = useWide()
  const [moneyChoice, setMoneyChoice] = useLocalStorage<boolean | null>('inventory:trackMoney', null)
  const trackMoney = showMoney(moneyChoice, items)
  // A column nobody has filled is a wall of blanks: hide it, and edit it in the opened row instead.
  const hasWorth = trackMoney && items.some((it) => it.unitValue > 0)
  const hasWhere = items.some((it) => it.location)
  const cols = columns.filter((c) => (c.key !== 'unitValue' || hasWorth) && (c.key !== 'location' || hasWhere))

  useEffect(() => {
    if (!undo) return
    if (undo.focus) undoRef.current?.focus()
    const t = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(t)
  }, [undo])

  // What the page shows: stored items with the game's category filled in and one spelling per place.
  // Edits always go back to the stored item by id, so neither is ever saved.
  const spell = placeSpelling(items)
  const viewItems = items.map((it) => ({ ...it, category: it.category || gameCategory(it.name), location: spell(it.location) }))
  const storedById = new Map(items.map((it) => [it.id, it]))

  // Include categories that items use even if removed from the list, so editing never hides them.
  const allCategories = [...new Set([...categories, ...items.map((it) => it.category).filter(Boolean)])]
  const locations = [...new Set([...DEFAULT_LOCATIONS, ...viewItems.map((it) => it.location).filter(Boolean)])]
  const sortKey = cols.some((c) => c.key === sort.key) ? sort.key : 'name'
  const byCat = byCategory(viewItems)
  const groups = [...byCat.filter((g) => g.category), ...byCat.filter((g) => !g.category)] // "Not sorted" last
  const filter = catFilter !== null && groups.some((g) => g.category === catFilter) ? catFilter : null

  // places, most items first
  const placeMap = new Map<string, { place: string; count: number; lines: number }>()
  for (const it of viewItems) {
    if (!it.location) continue
    const p = placeMap.get(it.location) ?? { place: it.location, count: 0, lines: 0 }
    p.count += it.quantity
    p.lines++
    placeMap.set(it.location, p)
  }
  const places = [...placeMap.values()].sort((a, b) => b.count - a.count || a.place.localeCompare(b.place))
  const place = placeFilter !== null && placeMap.has(placeFilter) ? placeFilter : null

  // filterAndSort treats '' as "any category", so the blank category and the place are filtered here instead
  const shown = filterAndSort(viewItems, query, filter ?? '', sortKey, sort.asc)
    .filter((it) => (filter !== '' || !it.category) && (place === null || it.location === place))
  // Same-name items in several places share one row; sorting by Where shows one row per place instead.
  const grouped = grouping && sortKey !== 'location'
  const qtySum = (b: Item[]) => b.reduce((n, it) => n + it.quantity, 0)
  const bundles: Item[][] = []
  const byName = new Map<string, Item[]>()
  for (const it of shown) {
    const b = grouped ? byName.get(it.name) : undefined
    if (b) b.push(it)
    else {
      bundles.push([it])
      byName.set(it.name, bundles[bundles.length - 1])
    }
  }
  if (grouped && sortKey === 'quantity') bundles.sort((a, b) => (qtySum(a) - qtySum(b)) * (sort.asc ? 1 : -1))
  const entries: ({ group: Item[] } | { it: Item; member: boolean })[] = bundles.flatMap((b) => b.length === 1
    ? [{ it: b[0], member: false }]
    : [{ group: b }, ...(openGroups.includes(b[0].name) ? b.map((it) => ({ it, member: true })) : [])])
  const all = totals(items)
  const view = totals(shown)
  const tone = fillTone(all.count, limit)
  const full = limit ? Math.min(1, all.count / limit) : 1
  const toneClass = tone ? `tone-${tone} inv-toned` : ''
  const toneSticker = tone && <span className={`sticker tone-${tone}${tone !== 'ok' ? ' is-filled' : ''}`}>{tone === 'ok' ? 'Room left' : tone === 'warn' ? 'Filling up' : all.count > limit! ? 'Over limit' : 'Nearly full'}</span>

  // Every change goes through here; only adds and deletes offer Undo, anything else drops the old snapshot.
  function commit(next: Item[], undoText?: string, focusUndo = false) {
    setUndo(undoText ? { text: undoText, prev: items, focus: focusUndo } : null)
    setItems(next)
  }

  function add(raw: Record<string, string>): string | null {
    const res = validateItem(raw)
    if ('errors' in res) return res.errors.join('; ')
    const r = addOrMerge(items, res.item, newId())
    commit(r.items, r.merged ? `Added ${res.item.quantity} to ${r.item.name} (now ${r.item.quantity}).` : `Added ${r.item.name}.`)
    return null
  }

  // takes the shown row, writes the stored one: the shown category and place spelling never leak into storage
  function update(shownItem: Item, field: keyof Item, v: string | number): string | null {
    const it = storedById.get(shownItem.id)
    if (!it) return null
    const res = validateItem({ ...it, [field]: v })
    if ('errors' in res) return res.errors.join('; ')
    commit(items.map((x) => (x.id === it.id ? { ...res.item, id: it.id } : x)))
    return null
  }

  function remove(it: Item) {
    commit(items.filter((x) => x.id !== it.id), `Deleted ${it.name}.`, true)
  }

  async function importFile(file: File) {
    const text = await file.text()
    const res = file.name.toLowerCase().endsWith('.json') ? parseJson(text) : parseCsv(text)
    if ('error' in res) return setImportMsg({ ok: false, text: res.error })
    if (replaceOnImport && items.length && !confirm(`Replace all ${items.length} items with ${res.items.length} imported items?`)) return
    const added = res.items.map((it) => ({ ...it, id: newId() }))
    commit(replaceOnImport ? added : [...items, ...added], `Imported ${added.length} items.`)
    const unknown = [...new Set(added.map((it) => it.category).filter((c) => c && !categories.includes(c)))]
    if (unknown.length) setCategories([...categories, ...unknown])
    setImportMsg({ ok: true, text: `Imported ${added.length} items${replaceOnImport ? ' (replaced the old list)' : ''}.` })
  }

  function addCategory(e: FormEvent) {
    e.preventDefault()
    const c = newCategory.trim()
    if (c && !categories.includes(c)) setCategories([...categories, c])
    setNewCategory('')
  }

  const toggleGroup = (name: string) =>
    setOpenGroups(openGroups.includes(name) ? openGroups.filter((g) => g !== name) : [...openGroups, name])

  // With a row's name in focus: Up and Down walk the rows, + and - change its count. Enter opens it (it is a button).
  function rowKeys(e: KeyboardEvent<HTMLTableSectionElement>) {
    const from = e.target as HTMLElement
    if (!from.classList.contains('inv-expand') || e.ctrlKey || e.metaKey || e.altKey) return // leave browser zoom alone
    const tr = from.closest('tr')!
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      let r: Element | null = tr
      do r = e.key === 'ArrowDown' ? r.nextElementSibling : r.previousElementSibling
      while (r && !r.classList.contains('inv-row'))
      const to = r ? r.querySelector<HTMLElement>('.inv-expand') : e.key === 'ArrowUp' ? findRef.current : null
      if (!to) return
      e.preventDefault()
      to.focus()
    } else if (e.key === '+' || e.key === '=' || e.key === '-') {
      const b = tr.querySelector<HTMLButtonElement>(`.stepper > button:${e.key === '-' ? 'first-child' : 'last-child'}`)
      if (!b || b.disabled) return
      e.preventDefault()
      b.click()
    }
  }

  const sortBy = (key: SortKey) => setSort(sort.key === key ? { key, asc: !sort.asc } : { key, asc: true })
  const filtered = shown.length !== items.length

  const clearFilters = () => { setQuery(''); setCatFilter(null); setPlaceFilter(null) }
  const q = query.trim().toLowerCase()
  // the column heads sit in the sticky head, outside the table: one set of widths drives both
  const colWidth = (key: SortKey) => (key === 'name' ? 'minmax(0, 1fr)' : `var(--inv-c-${key})`)
  const worthText = (n: number) => `worth ${money(n)}`
  const countWord = limit ? `of ${limit.toLocaleString()} items` : all.count === 1 ? 'item' : 'items'
  const filterWords = [filter !== null && catName(filter), place && `in ${place}`].filter(Boolean).join(', ')

  const limitField = (
    <label className="field inv-limit"><span>Your space limit</span>
      <input type="number" min="1" step="1" placeholder="none" value={limit ?? ''}
        onChange={(e) => { const n = Math.floor(Number(e.target.value)); setLimit(e.target.value && n > 0 ? n : null) }} />
      <span className="fine">Optional. Set how many items you can hold and the count turns orange, then red, as it fills.</span>
    </label>
  )
  const moneyToggle = (
    <label className="inv-check">
      <input type="checkbox" checked={trackMoney} onChange={(e) => setMoneyChoice(e.target.checked)} />
      Track what you paid and what things are worth
    </label>
  )

  // Storage: the count against your limit, what it is made of, what it is worth. The chips above the list are its legend.
  const storageBody = (
    <>
      <div className="inv-count">
        <p className="inv-count-main">
          <span className={`big-num ${toneClass}`}>{all.count.toLocaleString()}</span>
          <span className="inv-of">{countWord}</span>
        </p>
        {trackMoney && all.value > 0 && (
          <p className="inv-worth-total"><span className="label">Worth</span><b>{money(all.value)}</b></p>
        )}
        {limit !== null && <p className="fine inv-left">{all.count > limit ? `${(all.count - limit).toLocaleString()} over your limit` : `${(limit - all.count).toLocaleString()} space left`}</p>}
      </div>
      <div className={`inv-bar ${toneClass}`} aria-hidden="true">
        <span className="inv-bar-fill" style={{ width: `${full * 100}%` }}>
          {groups.map((g) => <span key={g.category} title={`${catName(g.category)}: ${g.count.toLocaleString()}`} style={{ flexGrow: g.count, ...catStyle(g.category) }}
            className={filter !== null && filter !== g.category ? 'inv-bar-dim' : undefined} />)}
        </span>
      </div>
      <p className="fine inv-bar-note">Categories come from the game's data where you haven't set one.</p>
      {trackMoney && all.cost > 0 && (
        <dl className="stats inv-money">
          <div className="stat"><dt className="label">Paid</dt><dd><Money n={all.cost} /></dd></div>
          <div className="stat"><dt className="label">Profit</dt><dd><Money n={all.profit} signed /></dd></div>
        </dl>
      )}
      {filtered && trackMoney && all.value > 0 && <p className="fine inv-money-view">What is shown is worth {money(view.value)}.</p>}
      <details className="fold inv-opts">
        <summary>Space limit and money</summary>
        {limitField}
        {moneyToggle}
      </details>
    </>
  )

  const placeRows = places.length > 0 && (
    <ul className="rows inv-places-list" aria-label="Places, most items first">
      {places.slice(0, 5).map((p) => (
        <li key={p.place}>
          <button type="button" className="row inv-place" aria-pressed={place === p.place}
            onClick={() => setPlaceFilter(place === p.place ? null : p.place)}>
            <span className="row-main">{p.place}</span>
            <span className="row-end"><b>{p.count.toLocaleString()}</b><span className="visually-hidden"> items</span></span>
          </button>
        </li>
      ))}
    </ul>
  )
  const morePlaces = places.length > 5 && <p className="fine inv-places-more">and {plural(places.length - 5, 'more place')}: sort the list by Where to see them all.</p>

  return (
    <div className="inventory">
      <h2 className="visually-hidden">Inventory</h2>

      <div className="split inv-split">
        <section className="win inv-list" aria-labelledby="inv-list-title">
          <div className="win-title">
            <span id="inv-list-title">Items</span>
            {items.length > 0 && (
              <span className="win-meta">
                {filtered
                  ? <><b>{view.count.toLocaleString()}</b> of {plural(all.count, 'item')}</>
                  : <><b>{all.lines.toLocaleString()}</b> kinds{places.length > 0 && ` in ${plural(places.length, 'place')}`}</>}
              </span>
            )}
          </div>
          {items.length === 0 ? (
            <div className="win-body">
              <div className="empty">
                <p>Storage is empty</p>
                <p className="muted">Load your save to bring in everything you own in the game.</p>
                <div className="empty-actions">
                  <button type="button" className="primary" onClick={openSaveLoader}>Load my save</button>
                  <button type="button" className="link" onClick={() => jumpTo(document.getElementById(ADD_ID))}>or add an item by hand</button>
                </div>
              </div>
            </div>
          ) : (
            <>
              <div className="win-sticky inv-head">
                <div className="toolbar inv-tools">
                  <label className="find">
                    <Icon name="search" size={16} />
                    <input ref={findRef} type="search" aria-label="Find an item" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an item"
                      onKeyDown={(e) => {
                        if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') }
                        else if (e.key === 'ArrowDown') {
                          const first = listRef.current?.querySelector<HTMLElement>('.inv-expand')
                          if (first) { e.preventDefault(); first.focus() }
                        }
                      }} />
                    <button type="button" className="icon quiet" aria-label="Clear the find field"
                      onClick={() => { setQuery(''); findRef.current?.focus() }}><Icon name="close" size={14} /></button>
                  </label>
                  {hasWhere && (
                    <label className="inv-check toolbar-end" title={grouping && !grouped ? 'Sorted by Where, so each place has its own row.' : undefined}>
                      <input type="checkbox" checked={grouping} onChange={(e) => setGrouping(e.target.checked)} />
                      <span>Group<span className="inv-wide-only"> same items</span></span>
                    </label>
                  )}
                </div>
                {(groups.length > 1 || place) && (
                  <div className="inv-chiprow scroll-row" role="group" aria-label="Show category">
                    {place && (
                      <button type="button" className="chip inv-chip-place" aria-pressed="true" onClick={() => setPlaceFilter(null)}
                        aria-label={`Showing ${place} only. Show every place`}>
                        In {place} <Icon name="close" size={14} />
                      </button>
                    )}
                    <button type="button" className="chip" aria-pressed={filter === null} onClick={() => setCatFilter(null)}>All <span className="inv-chip-n">{all.count.toLocaleString()}</span></button>
                    {groups.map((g) => (
                      <button key={g.category} type="button" className={`chip${g.category ? '' : ' inv-chip-quiet'}`} style={chipStyle(g.category)}
                        aria-pressed={filter === g.category} onClick={() => setCatFilter(filter === g.category ? null : g.category)}>
                        {catName(g.category)} <span className="inv-chip-n">{g.count.toLocaleString()}</span>
                      </button>
                    ))}
                  </div>
                )}
                {/* the column heads: the sort control, laid on the rows' own column widths so they stay on screen with the head */}
                <div className="inv-cols" role="group" aria-label="Sort the list" style={{ gridTemplateColumns: cols.map((c) => colWidth(c.key)).join(' ') }}>
                  {cols.map((c) => {
                    const on = sortKey === c.key
                    return (
                      <span key={c.key} className={`inv-h-${c.key}`}>
                        <button type="button" className={on ? 'is-on' : undefined} onClick={() => sortBy(c.key)}
                          aria-label={`Sort by ${c.label}${on ? (sort.asc ? ', ascending' : ', descending') : ''}`}>
                          {c.label}{on && <Icon name="chevron" size={14} className={sort.asc ? 'is-asc' : undefined} />}
                        </button>
                      </span>
                    )
                  })}
                </div>
              </div>
              <datalist id="inventory-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
              <datalist id="inventory-categories">{allCategories.map((c) => <option key={c} value={c} />)}</datalist>
              <div className="inv-rows">
                <table className="inv-table">
                  <caption className="visually-hidden">
                    Inventory items, sorted by {sortKey} {sort.asc ? 'ascending' : 'descending'}. Open an item for more details.
                  </caption>
                  <colgroup>{cols.map((c) => <col key={c.key} style={c.key === 'name' ? undefined : { width: `var(--inv-c-${c.key})` }} />)}</colgroup>
                  <thead className="visually-hidden">
                    <tr>
                      {cols.map((c) => (
                        <th key={c.key} scope="col" aria-sort={sortKey === c.key ? (sort.asc ? 'ascending' : 'descending') : 'none'}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody ref={listRef} onKeyDown={rowKeys}>
                    {entries.map((e) => {
                      if ('group' in e) {
                        const b = e.group
                        const name = b[0].name
                        const isOpen = openGroups.includes(name)
                        const worths = b.map((it) => it.unitValue).filter((v) => v > 0)
                        const lo = Math.min(...worths)
                        const hi = Math.max(...worths)
                        const total = qtySum(b)
                        const worthRange = worths.length ? (lo === hi ? money(lo) : `${money(lo)}–${money(hi)}`) : ''
                        return (
                          <tr key={`group-${name}`} className={`inv-row inv-group${isOpen ? ' inv-open' : ''}`}>
                            <th scope="row"><span className="inv-namecell">
                              <button type="button" className="inv-expand" aria-expanded={isOpen} title={name} onClick={() => toggleGroup(name)}>
                                <Icon name="chevron" size={16} />
                                <span className="inv-name"><Hit text={name} q={q} /></span>
                              </button>
                              <CatTag category={b[0].category} />
                              <Marks items={b} />
                            </span>
                            <Sub parts={[sortKey === 'unitValue' && worthRange && `worth ${worthRange}`, `in ${b.length} places`]} category={b[0].category} /></th>
                            {/* the total sits where a stepper's count does; each place's own stepper is one row down, once opened */}
                            <td className="inv-qty">
                              <span className="inv-qsum" title={isOpen ? undefined : 'Open the row to change each place'}><b>{total.toLocaleString()}</b></span>
                            </td>
                            {hasWorth && <td className="inv-worth">{worthRange || <Unknown />}</td>}
                            {hasWhere && <td className="inv-where"><span className="inv-places">in {b.length} places</span></td>}
                          </tr>
                        )
                      }
                      const { it, member } = e
                      const expanded = open === it.id
                      const stored = storedById.get(it.id) ?? it
                      const profit = it.quantity * (it.unitValue - it.unitCost)
                      return [
                        <tr key={it.id} className={`inv-row${expanded ? ' inv-open' : ''}${it.quantity === 0 ? ' inv-zero' : ''}${member ? ' inv-member' : ''}`}>
                          <th scope="row"><span className="inv-namecell">
                            <button type="button" className="inv-expand" aria-expanded={expanded} title={member ? undefined : it.name}
                              aria-controls={`inventory-more-${it.id}`} onClick={() => setOpen(expanded ? null : it.id)}>
                              <Icon name="chevron" size={16} />
                              {member
                                ? <span className="inv-name"><span className="visually-hidden">{it.name}, </span>{it.location || 'No place set'}</span>
                                : <span className="inv-name"><Hit text={it.name} q={q} /></span>}
                            </button>
                            {!member && <CatTag category={it.category} />}
                            <Marks items={[it]} />
                          </span>
                          {!member && <Sub parts={[sortKey === 'unitValue' && it.unitValue > 0 && worthText(it.unitValue), it.location]} category={it.category} />}</th>
                          <td className="inv-qty">
                            <span className="stepper" role="group" aria-label={`${it.name}${member ? ` in ${it.location || 'no place'}` : ''}, how many`}>
                              <button type="button" className="icon quiet" aria-label={`One fewer ${it.name}`} disabled={it.quantity <= 0}
                                onClick={(ev) => { flash(ev.currentTarget); update(it, 'quantity', it.quantity - 1) }}><Icon name="minus" size={16} /></button>
                              <EditCell value={it.quantity} label={`Quantity of ${it.name}`} onSave={(v) => update(it, 'quantity', v)} />
                              <button type="button" className="icon quiet" aria-label={`One more ${it.name}`}
                                onClick={(ev) => { flash(ev.currentTarget); update(it, 'quantity', it.quantity + 1) }}><Icon name="plus" size={16} /></button>
                            </span>
                          </td>
                          {hasWorth && (
                            <td className="inv-worth">
                              <EditCell value={it.unitValue || ''} numeric label={`Worth each of ${it.name}`}
                                onSave={(v) => update(it, 'unitValue', v)} />
                            </td>
                          )}
                          {hasWhere && (
                            <td className="inv-where">
                              <EditCell value={it.location} list="inventory-locations" label={`Location of ${it.name}`}
                                onSave={(v) => update(it, 'location', v)} />
                            </td>
                          )}
                        </tr>,
                        expanded && (
                          <tr key={`${it.id}-more`} id={`inventory-more-${it.id}`} className="inv-details">
                            <td colSpan={cols.length}><div className="inv-more">
                              <dl>
                                <div><dt>Name</dt><dd><EditCell value={it.name} label="Name" onSave={(v) => update(it, 'name', v)} /></dd></div>
                                <div><dt>Category</dt><dd><EditCell value={stored.category} list="inventory-categories" label={`Category of ${it.name}`}
                                  empty={it.category ? <span className="muted" title="From the game's data; set your own to replace it">{it.category}</span> : undefined}
                                  onSave={(v) => update(it, 'category', v)} /></dd></div>
                                <div className={hasWhere ? 'inv-where-more' : undefined}><dt>Where</dt><dd><EditCell value={it.location} list="inventory-locations"
                                  label={`Location of ${it.name}`} onSave={(v) => update(it, 'location', v)} /></dd></div>
                                {trackMoney && <>
                                  <div className={hasWorth ? 'inv-worth-more' : undefined}><dt>Worth each</dt><dd><EditCell value={it.unitValue || ''} numeric label={`Worth each of ${it.name}`}
                                    onSave={(v) => update(it, 'unitValue', v)} /></dd></div>
                                  <div><dt>Paid each</dt><dd><EditCell value={it.unitCost || ''} numeric label={`Paid each for ${it.name}`}
                                    onSave={(v) => update(it, 'unitCost', v)} /></dd></div>
                                  <div><dt>Profit (all)</dt><dd><Money n={it.unitCost ? profit : 0} signed /></dd></div>
                                </>}
                                <div className="inv-notes"><dt>Notes</dt><dd><EditCell value={it.notes} label={`Notes for ${it.name}`}
                                  empty={<span className="muted">None</span>} onSave={(v) => update(it, 'notes', v)} /></dd></div>
                              </dl>
                              <button type="button" className="danger inv-delete" aria-label={`Delete ${it.name}`} onClick={() => remove(it)}>Delete</button>
                            </div></td>
                          </tr>
                        ),
                      ]
                    })}
                  </tbody>
                </table>
                {shown.length === 0 && (
                  <div className="empty">
                    <p>Nothing matches</p>
                    <p className="muted">No item fits {query.trim() ? <>“{query.trim()}”</> : 'this filter'}{filterWords && query.trim() ? ` (${filterWords})` : ''}.</p>
                    <div className="empty-actions">
                      <button type="button" onClick={clearFilters}>Clear</button>
                      {query.trim() && <button type="button" onClick={() => { setAddSeed({ text: query.trim() }); clearFilters() }}>Add “{query.trim()}”</button>}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
          {/* No height of its own: it rides the foot of the screen while the list is on it (a toast over the tab bar on
              phones), so Undo is in reach after a delete far down the list and nothing in the list ever moves. */}
          <div className="inv-float">
            {items.length > 0 && (
              <p className="inv-keys" aria-hidden="true">
                <span><span className="kbd">↑</span><span className="kbd">↓</span> move</span>
                <span><span className="kbd">+</span><span className="kbd">−</span> count</span>
                <span><span className="kbd">Enter</span> open</span>
              </p>
            )}
            <p role="status" className="undo-line is-toast">
              {undo && <span key={undo.text}>{undo.text} <button ref={undoRef} type="button" className="link" onClick={() => { setItems(undo.prev); setUndo(null) }}>Undo</button></span>}
            </p>
          </div>
        </section>

        <aside className="split-aside stack inv-aside">
          <section className="win is-open inv-addwin" aria-labelledby="inv-add-title">
            <div className="win-title"><span id="inv-add-title">Add item</span></div>
            <div className="win-body"><AddBox onAdd={add} onPrices={() => { if (!trackMoney) setMoneyChoice(true) }} seed={addSeed} unlit={items.length === 0} /></div>
          </section>

          {/* empty, the Items window already says so: Storage waits for something to count */}
          {items.length === 0 ? null : wide ? (
            <section className="win inv-sum" aria-labelledby="inv-sum-title">
              <div className="win-title"><span id="inv-sum-title">Storage</span>{toneSticker}</div>
              <div className="win-body inv-sum-body">{storageBody}</div>
              {places.length > 0 && <>
                <h3 className="label inv-places-head">Places<span className="fine"> · press one to show only it</span></h3>
                <div className="win-body is-flush">{placeRows}</div>
                {morePlaces}
              </>}
            </section>
          ) : (
            <details className="disclosure inv-sum-fold">
              <summary>
                <span><b className={toneClass}>{all.count.toLocaleString()}</b> {countWord}{trackMoney && all.value > 0 ? <>, worth <b>{money(all.value)}</b></> : null}</span>
                {toneSticker}
              </summary>
              <div className="inv-sum-body">{storageBody}</div>
              {places.length > 0 && <>
                <h3 className="label inv-places-head">Places</h3>
                {placeRows}
                {morePlaces}
              </>}
            </details>
          )}
        </aside>
      </div>

      <div className="inv-foot">
        <details className="disclosure">
          <summary>Import / export</summary>
          <div className="inv-flex">
            <button type="button" disabled={!items.length} onClick={() => download('inventory.json', toJson(items), 'application/json')}>Export JSON</button>
            <button type="button" disabled={!items.length} onClick={() => download('inventory.csv', toCsv(items), 'text/csv')}>Export CSV</button>
            <label className="field inv-file"><span>Import file (.json or .csv)</span>
              <input type="file" accept=".json,.csv,application/json,text/csv"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
            </label>
            <label className="inv-check">
              <input type="checkbox" checked={replaceOnImport} onChange={(e) => setReplaceOnImport(e.target.checked)} />
              Replace my list (otherwise add to it)
            </label>
          </div>
          <p className="muted">CSV columns: name, category, quantity, unitCost, unitValue, location, notes. Only name and quantity are required. A file with any bad row is rejected whole and your list is left untouched.</p>
          {importMsg && <p role="status" className={importMsg.ok ? '' : 'inv-error'}>{importMsg.text}</p>}
        </details>

        <details className="disclosure">
          <summary>Edit categories</summary>
          <p className="muted">Suggested when you edit an item's category. An item without one shows the category the game's data gives its exact name; set your own to replace it. Removing a category here does not change items that use it.</p>
          <ul className="inv-chips">
            {categories.map((c) => (
              <li key={c}>
                <span className="swatch" style={swatchStyle(c)} aria-hidden="true" />
                {c}
                <button type="button" className="icon quiet" aria-label={`Remove category ${c}`} onClick={() => setCategories(categories.filter((x) => x !== c))}><Icon name="close" size={14} /></button>
              </li>
            ))}
          </ul>
          <form onSubmit={addCategory} className="inv-flex">
            <label className="field"><span>New category</span><input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} /></label>
            <button type="submit" className="unlit">Add category</button>
            <button type="button" onClick={() => setCategories(DEFAULT_CATEGORIES)}>Reset to defaults</button>
          </form>
        </details>
      </div>
    </div>
  )
}
