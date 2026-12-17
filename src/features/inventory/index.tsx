import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { openSaveLoader } from '../../lib/save/open'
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

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'Item' },
  { key: 'quantity', label: 'Qty', numeric: true },
  { key: 'unitValue', label: 'Worth', numeric: true },
  { key: 'location', label: 'Where' },
]

const ICON = {
  right: 'M6 3.5 10.5 8 6 12.5',
  down: 'M3.5 6 8 10.5 12.5 6',
  up: 'M3.5 10 8 5.5 12.5 10',
  minus: 'M3.5 8h9',
  plus: 'M8 3.5v9M3.5 8h9',
  x: 'M4.5 4.5l7 7M11.5 4.5l-7 7',
}
function Icon({ d }: { d: string }) {
  return (
    <svg className="inv-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>
  )
}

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

// Category as a small bright tag; one without a colour is an outline. Blank shows nothing: most save items have none.
function CatTag({ category }: { category: string }) {
  if (!category) return null
  return <span className={`inv-cat${categoryColor(category) ? '' : ' inv-cat-none'}`} style={catStyle(category)}>{category}</span>
}

// Money figure; zero shows a muted dash so empty totals don't look like good news.
function Money({ n, signed }: { n: number; signed?: boolean }) {
  if (!n) return <span className="muted">–</span>
  return <span className={signed ? (n < 0 ? 'inv-neg' : 'inv-pos') : undefined}>{money(n)}</span>
}

// The one primary action: type a game item, press Enter. See enterPick for which suggestion Enter takes.
function AddBox({ onAdd, trackMoney, onTrackMoney }: {
  onAdd: (raw: Record<string, string>) => string | null
  trackMoney: boolean
  onTrackMoney: () => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [qty, setQty] = useState('1')
  const [cost, setCost] = useState('')
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [arrowed, setArrowed] = useState(false)
  const [error, setError] = useState('')
  const matches = open ? searchCatalog(CATALOG, text) : []
  const pickIndex = enterPick(matches, text, active, arrowed)
  const hit = pickIndex >= 0 ? matches[pickIndex] : undefined
  const known = findCatalogItem(CATALOG, text)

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
      unitCost: trackMoney ? cost : '', unitValue: trackMoney ? value : '' })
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
    <form onSubmit={submit} className="inv-add" aria-label="Add item">
      <div className="inv-combo">
        <label htmlFor={ADD_ID}>Item</label>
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
        <span id={`${id}-hint`} className="inv-hint" aria-live="polite">{hint}</span>
      </div>
      <label className="inv-small">Qty<input type="number" min="0" step="1" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      {trackMoney && <>
        <label className="inv-small">Paid each
          <input type="number" placeholder="optional" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <label className="inv-small">Worth each
          <input type="number" placeholder="optional" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      </>}
      <button type="submit" className="inv-add-btn">Add</button>
      {!trackMoney && <button type="button" className="inv-link inv-wide inv-addprice" onClick={onTrackMoney}>Add what you paid and what it's worth</button>}
      {error && <p role="alert" className="inv-error inv-wide">{error}</p>}
    </form>
  )
}

// Shows a value as text; click (or Enter) to edit, Enter or leaving the box saves, Escape cancels.
function EditCell({ value, label, numeric, list, onSave }: {
  value: string | number
  label: string
  numeric?: boolean
  list?: string
  onSave: (v: string) => string | null
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState('')
  const closing = useRef(false) // the input's blur after Enter/Escape unmounts it must not save again
  if (draft === null) {
    return (
      <button type="button" className="inv-cell" aria-label={`${label}: ${value === '' ? 'empty' : value}. Edit`}
        onClick={() => { closing.current = false; setDraft(String(value)); setError('') }}>
        {value === '' ? <span className="inv-blank">add</span> : numeric ? money(Number(value)) : value}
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
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true })
  const [open, setOpen] = useState<string | null>(null)
  const [grouping, setGrouping] = useLocalStorage<boolean>('inventory:group', true)
  const [openGroups, setOpenGroups] = useState<string[]>([])
  const [undo, setUndo] = useState<{ text: string; prev: Item[] } | null>(null)
  const [replaceOnImport, setReplaceOnImport] = useState(false)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [newCategory, setNewCategory] = useState('')
  const [moneyChoice, setMoneyChoice] = useLocalStorage<boolean | null>('inventory:trackMoney', null)
  const trackMoney = showMoney(moneyChoice, items)
  // A column nobody has filled is a wall of blanks: hide it, and edit it in the opened row instead.
  const hasWorth = trackMoney && items.some((it) => it.unitValue > 0)
  const hasWhere = items.some((it) => it.location)
  const cols = columns.filter((c) => (c.key !== 'unitValue' || hasWorth) && (c.key !== 'location' || hasWhere))

  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(t)
  }, [undo])

  // Include categories that items use even if removed from the list, so editing never hides them.
  const allCategories = [...new Set([...categories, ...items.map((it) => it.category).filter(Boolean)])]
  const locations = [...new Set([...DEFAULT_LOCATIONS, ...items.map((it) => it.location).filter(Boolean)])]
  const sortKey = cols.some((c) => c.key === sort.key) ? sort.key : 'name'
  const groups = byCategory(items)
  const filter = catFilter !== null && groups.some((g) => g.category === catFilter) ? catFilter : null
  // filterAndSort treats '' as "any category", so the blank category is filtered here instead
  const shown = filterAndSort(items, query, filter ?? '', sortKey, sort.asc).filter((it) => filter !== '' || !it.category)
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
  function commit(next: Item[], undoText?: string) {
    setUndo(undoText ? { text: undoText, prev: items } : null)
    setItems(next)
  }

  function add(raw: Record<string, string>): string | null {
    const res = validateItem(raw)
    if ('errors' in res) return res.errors.join('; ')
    const r = addOrMerge(items, res.item, newId())
    commit(r.items, r.merged ? `Added ${res.item.quantity} to ${r.item.name} (now ${r.item.quantity}).` : `Added ${r.item.name}.`)
    return null
  }

  function update(it: Item, field: keyof Item, v: string | number): string | null {
    const res = validateItem({ ...it, [field]: v })
    if ('errors' in res) return res.errors.join('; ')
    commit(items.map((x) => (x.id === it.id ? { ...res.item, id: it.id } : x)))
    return null
  }

  function remove(it: Item) {
    commit(items.filter((x) => x.id !== it.id), `Deleted ${it.name}.`)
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

  const sortBy = (key: SortKey) => setSort(sort.key === key ? { key, asc: !sort.asc } : { key, asc: true })
  const filtered = shown.length !== items.length

  const limitField = (
    <label className="inv-limit">Your space limit
      <input type="number" min="1" step="1" placeholder="none" value={limit ?? ''}
        onChange={(e) => { const n = Math.floor(Number(e.target.value)); setLimit(e.target.value && n > 0 ? n : null) }} />
      <span className="inv-hint">Optional. Set how many items you can hold and the count turns orange, then red, as it fills.</span>
    </label>
  )
  const moneyToggle = (
    <label className="inv-check">
      <input type="checkbox" checked={trackMoney} onChange={(e) => setMoneyChoice(e.target.checked)} />
      Track what you paid and what things are worth
    </label>
  )

  return (
    <div className="inventory">
      <h2 className="visually-hidden">Inventory</h2>

      <section className="win is-open inv-addwin" aria-labelledby="inv-add-title">
        <div className="win-title"><span id="inv-add-title">Add to storage</span><span className="win-meta">type, then Enter</span></div>
        <div className="win-body"><AddBox onAdd={add} trackMoney={trackMoney} onTrackMoney={() => setMoneyChoice(true)} /></div>
      </section>

      <div className="inv-work">
        <section className={`win inv-sum${items.length ? '' : ' inv-sum-empty'}`} aria-labelledby="inv-sum-title">
          <div className="win-title"><span id="inv-sum-title">Storage</span>
            {toneSticker}
          </div>
          <div className="win-body">
            {items.length > 0 && <>
              <p className="inv-count">
                <span className={`big-num inv-big ${toneClass}`}>{all.count.toLocaleString()}</span>
                <span className="inv-of">{limit ? `of ${limit.toLocaleString()} items` : all.count === 1 ? 'item' : 'items'}</span>
                <span className="inv-sub">{plural(all.lines, 'different item')}{limit ? `, ${Math.max(0, limit - all.count).toLocaleString()} space left` : ''}</span>
              </p>
              <div className={`inv-bar ${toneClass}`} aria-hidden="true">
                <span className="inv-bar-fill" style={{ width: `${full * 100}%` }}>
                  {groups.map((g) => <span key={g.category} style={{ flexGrow: g.count, ...catStyle(g.category) }} className={filter !== null && filter !== g.category ? 'inv-bar-dim' : undefined} />)}
                </span>
              </div>
              <ul className="inv-cats" aria-label="Items by category">
                {groups.map((g) => (
                  <li key={g.category} style={catStyle(g.category)}>
                    <span className={`inv-swatch${g.category ? '' : ' inv-swatch-none'}`} aria-hidden="true" />
                    <span className="inv-cats-name">{g.category || 'No category'}</span>
                    <span className="inv-cats-n">{g.count.toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </>}
            {trackMoney && items.length > 0 && (
              <dl className="inv-money">
                <div><dt>Worth</dt><dd className={all.value ? 'inv-pos' : undefined}><Money n={all.value} /></dd></div>
                <div><dt>Paid</dt><dd><Money n={all.cost} /></dd></div>
                <div><dt>Profit</dt><dd><Money n={all.cost ? all.profit : 0} signed /></dd></div>
              </dl>
            )}
            <details className="inv-opts">
              <summary>Space limit and money</summary>
              {limitField}
              {moneyToggle}
            </details>
          </div>
        </section>

        <section className="win inv-list" aria-labelledby="inv-list-title">
          <div className="win-title">
            <span id="inv-list-title">Items</span>
            {items.length > 0 && (
              <label className="inv-filter">
                <span className="visually-hidden">Filter the list</span>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter…" />
              </label>
            )}
          </div>
          <p role="status" className="inv-undo">
            {undo && <>{undo.text} <button type="button" className="inv-link" onClick={() => { setItems(undo.prev); setUndo(null) }}>Undo</button></>}
          </p>
          {items.length === 0 ? (
            <div className="win-body inv-empty">
              <p className="inv-empty-head">Storage is empty</p>
              <p className="muted">Type an item above and press Enter, or load your save to bring in everything you own in the game.</p>
              <button type="button" onClick={openSaveLoader}>Load my save</button>
            </div>
          ) : (
            <>
              {groups.length > 1 && (
                <div className="inv-chiprow scroll-row" role="group" aria-label="Show category">
                  <button type="button" className="chip" aria-pressed={filter === null} onClick={() => setCatFilter(null)}>All <span className="inv-chip-n">{all.count.toLocaleString()}</span></button>
                  {groups.map((g) => (
                    <button key={g.category} type="button" className="chip" style={chipStyle(g.category)}
                      aria-pressed={filter === g.category} onClick={() => setCatFilter(filter === g.category ? null : g.category)}>
                      {g.category || 'No category'} <span className="inv-chip-n">{g.count.toLocaleString()}</span>
                    </button>
                  ))}
                </div>
              )}
              {!filtered && (
                <p className="inv-sumline">
                  <b className={toneClass}>{all.count.toLocaleString()}</b> {limit ? `of ${limit.toLocaleString()} items` : all.count === 1 ? 'item' : 'items'}, {plural(all.lines, 'different item')}{hasWorth && <>, worth {money(all.value)}</>} {toneSticker}
                </p>
              )}
              {hasWhere && (
                <div className="inv-viewrow">
                  <label className="inv-check">
                    <input type="checkbox" checked={grouping} onChange={(e) => setGrouping(e.target.checked)} />
                    Group same items
                  </label>
                  {grouping && !grouped && <span className="inv-hint">Sorted by Where, so each place has its own row.</span>}
                </div>
              )}
              {filtered && (
                <p className="inv-showing">
                  Showing {shown.length} of {plural(all.lines, 'different item')} ({view.count.toLocaleString()} in all{hasWorth && `, worth ${money(view.value)}`}).
                </p>
              )}
              <datalist id="inventory-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
              <datalist id="inventory-categories">{allCategories.map((c) => <option key={c} value={c} />)}</datalist>
              <div className="inv-scroll">
                <table className="inv-table">
                  <caption className="visually-hidden">
                    Inventory items, sorted by {sortKey} {sort.asc ? 'ascending' : 'descending'}. Open an item for more details.
                  </caption>
                  <thead>
                    <tr>
                      {cols.map((c) => (
                        <th key={c.key} scope="col" className={`${c.numeric ? 'inv-num' : ''} inv-col-${c.key}`}
                          aria-sort={sortKey === c.key ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
                          <button type="button" onClick={() => sortBy(c.key)}>
                            {c.label}{sortKey === c.key && <Icon d={sort.asc ? ICON.up : ICON.down} />}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((e) => {
                      if ('group' in e) {
                        const b = e.group
                        const name = b[0].name
                        const isOpen = openGroups.includes(name)
                        const worths = b.map((it) => it.unitValue).filter((v) => v > 0)
                        const lo = Math.min(...worths)
                        const hi = Math.max(...worths)
                        return (
                          <tr key={`group-${name}`} className={`inv-row inv-group${isOpen ? ' inv-open' : ''}`}>
                            <th scope="row"><span className="inv-namecell">
                              <button type="button" className="inv-expand" aria-expanded={isOpen}
                                onClick={() => setOpenGroups(isOpen ? openGroups.filter((g) => g !== name) : [...openGroups, name])}>
                                <Icon d={isOpen ? ICON.down : ICON.right} />
                                <span className="inv-name">{name}</span>
                              </button>
                              <CatTag category={b[0].category} />
                            </span></th>
                            <td className="inv-num inv-qty"><span className="inv-total">{qtySum(b).toLocaleString()}</span></td>
                            {hasWorth && <td className="inv-num inv-worth">{worths.length ? (lo === hi ? money(lo) : `${money(lo)}–${money(hi)}`) : ''}</td>}
                            {hasWhere && <td className="inv-where">in {b.length} places</td>}
                          </tr>
                        )
                      }
                      const { it, member } = e
                      const expanded = open === it.id
                      const profit = it.quantity * (it.unitValue - it.unitCost)
                      return [
                        <tr key={it.id} className={`inv-row${expanded ? ' inv-open' : ''}${it.quantity === 0 ? ' inv-zero' : ''}${member ? ' inv-member' : ''}`}>
                          <th scope="row"><span className="inv-namecell">
                            <button type="button" className="inv-expand" aria-expanded={expanded}
                              aria-controls={`inventory-more-${it.id}`} onClick={() => setOpen(expanded ? null : it.id)}>
                              <Icon d={expanded ? ICON.down : ICON.right} />
                              {member
                                ? <span className="inv-name"><span className="visually-hidden">{it.name}, </span>{it.location || 'No place set'}</span>
                                : <span className="inv-name">{it.name}</span>}
                            </button>
                            {!member && <CatTag category={it.category} />}
                          </span></th>
                          <td className="inv-num inv-qty">
                            <span className="inv-step">
                              <button type="button" aria-label={`One fewer ${it.name}`} disabled={it.quantity <= 0}
                                onClick={() => update(it, 'quantity', it.quantity - 1)}><Icon d={ICON.minus} /></button>
                              <EditCell value={it.quantity} label={`Quantity of ${it.name}`} onSave={(v) => update(it, 'quantity', v)} />
                              <button type="button" aria-label={`One more ${it.name}`}
                                onClick={() => update(it, 'quantity', it.quantity + 1)}><Icon d={ICON.plus} /></button>
                            </span>
                          </td>
                          {hasWorth && (
                            <td className="inv-num inv-worth">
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
                            <td colSpan={cols.length}>
                              <dl>
                                <div><dt>Name</dt><dd><EditCell value={it.name} label="Name" onSave={(v) => update(it, 'name', v)} /></dd></div>
                                <div><dt>Category</dt><dd><EditCell value={it.category} list="inventory-categories" label={`Category of ${it.name}`}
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
                                <div className="inv-wide"><dt>Notes</dt><dd><EditCell value={it.notes} label={`Notes for ${it.name}`}
                                  onSave={(v) => update(it, 'notes', v)} /></dd></div>
                              </dl>
                              <button type="button" className="inv-delete" aria-label={`Delete ${it.name}`} onClick={() => remove(it)}>Delete</button>
                            </td>
                          </tr>
                        ),
                      ]
                    })}
                  </tbody>
                </table>
                {shown.length === 0 && <p className="inv-showing">Nothing matches. Clear the filter to see everything.</p>}
              </div>
            </>
          )}
        </section>
      </div>

      <details className="disclosure">
        <summary>Import / export</summary>
        <div className="inv-flex">
          <button type="button" disabled={!items.length} onClick={() => download('inventory.json', toJson(items), 'application/json')}>Export JSON</button>
          <button type="button" disabled={!items.length} onClick={() => download('inventory.csv', toCsv(items), 'text/csv')}>Export CSV</button>
          <label className="inv-file">Import file (.json or .csv)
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
        <p className="muted">Suggested when you edit an item's category. Game items fill their own category automatically. Removing one does not change items that use it.</p>
        <ul className="inv-chips">
          {categories.map((c) => (
            <li key={c} style={catStyle(c)}>
              <span className="inv-swatch" aria-hidden="true" />
              {c}
              <button type="button" aria-label={`Remove category ${c}`} onClick={() => setCategories(categories.filter((x) => x !== c))}><Icon d={ICON.x} /></button>
            </li>
          ))}
        </ul>
        <form onSubmit={addCategory} className="inv-flex">
          <label>New category<input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} /></label>
          <button type="submit">Add category</button>
          <button type="button" onClick={() => setCategories(DEFAULT_CATEGORIES)}>Reset to defaults</button>
        </form>
      </details>
    </div>
  )
}
