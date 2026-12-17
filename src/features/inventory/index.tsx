import { useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATALOG, findCatalogItem, searchCatalog } from './catalog'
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
  { key: 'unitValue', label: 'Worth each', numeric: true },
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

const catStyle = (category: string) => {
  const c = categoryColor(category)
  return c ? ({ '--cat': c } as CSSProperties) : undefined
}

// Category as a small bright tag; a blank category is an outline so it still reads as 'none'.
function CatTag({ category }: { category: string }) {
  return <span className={`inv-cat${categoryColor(category) ? '' : ' inv-cat-none'}`} style={catStyle(category)}>{category || 'No category'}</span>
}

// The one primary action: type a game item, press Enter. The top suggestion is highlighted, so Enter adds it;
// Escape closes the list so Enter adds the name exactly as typed.
function AddBox({ onAdd, trackMoney }: {
  onAdd: (raw: Record<string, string>) => string | null
  trackMoney: boolean
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [qty, setQty] = useState('1')
  const [cost, setCost] = useState('')
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [error, setError] = useState('')
  const matches = open ? searchCatalog(CATALOG, text) : []
  const hit = matches[active]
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
      if (n) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1))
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
          aria-activedescendant={hit ? `${id}-opt-${active}` : undefined}
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          placeholder="Type an item, e.g. PowerBloc"
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0) }}
          onKeyDown={onKey}
          onBlur={() => setOpen(false)}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Game items" className="inv-suggest" hidden={!matches.length}>
          {matches.map((m, i) => (
            <li key={m.name} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(m.name) }} onMouseEnter={() => setActive(i)}>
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
        {value === '' ? <span className="muted">add</span> : numeric ? money(Number(value)) : value}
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
  const [undo, setUndo] = useState<{ text: string; prev: Item[] } | null>(null)
  const [replaceOnImport, setReplaceOnImport] = useState(false)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [newCategory, setNewCategory] = useState('')
  const [moneyChoice, setMoneyChoice] = useLocalStorage<boolean | null>('inventory:trackMoney', null)
  const trackMoney = showMoney(moneyChoice, items)
  const cols = trackMoney ? columns : columns.filter((c) => c.key !== 'unitValue')

  // Include categories that items use even if removed from the list, so editing never hides them.
  const allCategories = [...new Set([...categories, ...items.map((it) => it.category).filter(Boolean)])]
  const locations = [...new Set([...DEFAULT_LOCATIONS, ...items.map((it) => it.location).filter(Boolean)])]
  const sortKey = !trackMoney && sort.key === 'unitValue' ? 'name' : sort.key
  const groups = byCategory(items)
  const filter = catFilter !== null && groups.some((g) => g.category === catFilter) ? catFilter : null
  // filterAndSort treats '' as "any category", so the blank category is filtered here instead
  const shown = filterAndSort(items, query, filter ?? '', sortKey, sort.asc).filter((it) => filter !== '' || !it.category)
  const all = totals(items)
  const view = totals(shown)
  const tone = fillTone(all.count, limit)
  const full = limit ? Math.min(1, all.count / limit) : 1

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

  return (
    <div className="inventory">
      <h2 className="visually-hidden">Inventory</h2>

      <section className="win inv-addwin" aria-labelledby="inv-add-title">
        <div className="win-title"><span id="inv-add-title">Add to storage</span><span className="win-meta">type, then Enter</span></div>
        <div className="win-body"><AddBox onAdd={add} trackMoney={trackMoney} /></div>
      </section>

      <p role="status" className="inv-undo">
        {undo && <>{undo.text} <button type="button" className="inv-link" onClick={() => { setItems(undo.prev); setUndo(null) }}>Undo</button></>}
      </p>

      <div className="inv-work">
        <section className="win inv-sum" aria-labelledby="inv-sum-title">
          <div className="win-title"><span id="inv-sum-title">Storage</span>
            {tone && <span className={`sticker tone-${tone}${tone !== 'ok' ? ' is-filled' : ''}`}>{tone === 'ok' ? 'Room left' : tone === 'warn' ? 'Filling up' : all.count > limit! ? 'Over limit' : 'Nearly full'}</span>}
          </div>
          <div className="win-body">
            <p className="inv-count">
              <span className={`big-num inv-tone-${all.count ? tone ?? 'none' : 'zero'}`}>{all.count.toLocaleString()}</span>
              {limit ? <span className="inv-of">of {limit.toLocaleString()} items</span> : <span className="inv-of">{all.count === 1 ? 'item' : 'items'}</span>}
              <span className="inv-sub">in {plural(all.lines, 'line')}{limit ? `, ${Math.max(0, limit - all.count).toLocaleString()} space left` : ''}</span>
            </p>
            <div className={`inv-bar${limit ? ` inv-bar-limit inv-bar-${tone}` : ''}`} aria-hidden="true">
              <span className="inv-bar-fill" style={{ width: `${full * 100}%` }}>
                {groups.map((g) => <span key={g.category} style={{ flexGrow: g.count, ...catStyle(g.category) }} className={filter !== null && filter !== g.category ? 'inv-bar-dim' : undefined} />)}
              </span>
            </div>
            <label className="inv-limit">Your space limit
              <input type="number" min="1" step="1" placeholder='none' value={limit ?? ''}
                onChange={(e) => { const n = Math.floor(Number(e.target.value)); setLimit(e.target.value && n > 0 ? n : null) }} />
              <span className="inv-hint">Optional. Set how many items you can hold and the bar turns orange, then red, as it fills.</span>
            </label>

            {groups.length > 0 && <>
              <h3 className="inv-h">By category</h3>
              <ul className="inv-cats" aria-label="Filter by category">
                {groups.map((g) => (
                  <li key={g.category}>
                    <button type="button" aria-pressed={filter === g.category} style={catStyle(g.category)}
                      onClick={() => setCatFilter(filter === g.category ? null : g.category)}>
                      <span className={`inv-swatch${g.category ? '' : ' inv-swatch-none'}`} aria-hidden="true" />
                      <span className="inv-cats-name">{g.category || 'No category'}</span>
                      <span className="inv-cats-n">{g.count.toLocaleString()}</span>
                    </button>
                  </li>
                ))}
              </ul>
              {filter !== null && <button type="button" className="inv-link" onClick={() => setCatFilter(null)}>Show all categories</button>}
            </>}

            <h3 className="inv-h">Money</h3>
            {trackMoney && items.length > 0 && (
              <dl className="inv-money">
                <div><dt>Worth</dt><dd className="inv-worth">{money(all.value)}</dd></div>
                <div><dt>Paid</dt><dd>{money(all.cost)}</dd></div>
                <div><dt>Profit</dt><dd className={all.profit < 0 ? 'inv-neg' : 'inv-pos'}>{money(all.profit)}</dd></div>
              </dl>
            )}
            <label className="inv-check">
              <input type="checkbox" checked={trackMoney} onChange={(e) => setMoneyChoice(e.target.checked)} />
              Track what you paid and what things are worth
            </label>
          </div>
        </section>

        <section className="win inv-list" aria-labelledby="inv-list-title">
          <div className="win-title">
            <span id="inv-list-title">Items</span>
            {items.length > 0 && <span className="win-meta inv-meta"><b className={`inv-tone-${tone ?? 'none'}`}>{all.count.toLocaleString()}</b>{limit ? ` / ${limit.toLocaleString()}` : ' items'}</span>}
            {items.length > 0 && (
              <label className="inv-filter">
                <span className="visually-hidden">Filter the list</span>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter…" />
              </label>
            )}
          </div>
          {items.length === 0 ? (
            <div className="win-body inv-empty">
              <p className="inv-empty-head">Storage is empty</p>
              <p>Type an item in <strong>Add to storage</strong> and press Enter, or press <strong>Load my save</strong> at the
                top of the page to bring in everything you own in the game.</p>
              <button type="button" className="primary" onClick={() => document.getElementById(ADD_ID)?.focus()}>Add an item</button>
            </div>
          ) : (
            <>
              {filtered && (
                <p className="inv-showing">
                  Showing {plural(shown.length, 'line')} ({plural(view.count, 'item')}{trackMoney && `, worth ${money(view.value)}`}) of {all.lines}.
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
                            {c.label}{sortKey === c.key ? (sort.asc ? ' ▲' : ' ▼') : ''}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((it) => {
                      const expanded = open === it.id
                      const profit = it.quantity * (it.unitValue - it.unitCost)
                      return [
                        <tr key={it.id} className={`inv-row${expanded ? ' inv-open' : ''}${it.quantity === 0 ? ' inv-zero' : ''}`} style={catStyle(it.category)}>
                          <th scope="row"><span className="inv-namecell">
                            <button type="button" className="inv-expand" aria-expanded={expanded}
                              aria-controls={`inventory-more-${it.id}`} onClick={() => setOpen(expanded ? null : it.id)}>
                              <span className="inv-chev" aria-hidden="true">{expanded ? '▾' : '▸'}</span>
                              <span className="inv-name">{it.name}</span>
                            </button>
                            <CatTag category={it.category} />
                          </span></th>
                          <td className="inv-num inv-qty">
                            <span className="inv-step">
                              <button type="button" aria-label={`One fewer ${it.name}`} disabled={it.quantity <= 0}
                                onClick={() => update(it, 'quantity', it.quantity - 1)}>−</button>
                              <EditCell value={it.quantity} label={`Quantity of ${it.name}`} onSave={(v) => update(it, 'quantity', v)} />
                              <button type="button" aria-label={`One more ${it.name}`}
                                onClick={() => update(it, 'quantity', it.quantity + 1)}>+</button>
                            </span>
                          </td>
                          {trackMoney && (
                            <td className="inv-num">
                              <EditCell value={it.unitValue || ''} numeric label={`Worth each of ${it.name}`}
                                onSave={(v) => update(it, 'unitValue', v)} />
                            </td>
                          )}
                          <td className="inv-where">
                            <EditCell value={it.location} list="inventory-locations" label={`Location of ${it.name}`}
                              onSave={(v) => update(it, 'location', v)} />
                          </td>
                        </tr>,
                        expanded && (
                          <tr key={`${it.id}-more`} id={`inventory-more-${it.id}`} className="inv-details" style={catStyle(it.category)}>
                            <td colSpan={cols.length}>
                              <dl>
                                <div><dt>Name</dt><dd><EditCell value={it.name} label="Name" onSave={(v) => update(it, 'name', v)} /></dd></div>
                                <div><dt>Category</dt><dd><EditCell value={it.category} list="inventory-categories" label={`Category of ${it.name}`}
                                  onSave={(v) => update(it, 'category', v)} /></dd></div>
                                <div className="inv-where-more"><dt>Where</dt><dd><EditCell value={it.location} list="inventory-locations"
                                  label={`Location of ${it.name}`} onSave={(v) => update(it, 'location', v)} /></dd></div>
                                {trackMoney && <>
                                  <div><dt>Paid each</dt><dd><EditCell value={it.unitCost || ''} numeric label={`Paid each for ${it.name}`}
                                    onSave={(v) => update(it, 'unitCost', v)} /></dd></div>
                                  <div><dt>Profit (all)</dt><dd className={profit < 0 ? 'inv-neg' : 'inv-pos'}>{money(profit)}</dd></div>
                                </>}
                                <div className="inv-wide"><dt>Notes</dt><dd><EditCell value={it.notes} label={`Notes for ${it.name}`}
                                  onSave={(v) => update(it, 'notes', v)} /></dd></div>
                              </dl>
                              <button type="button" className="inv-delete" onClick={() => remove(it)}>Delete {it.name}</button>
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

      <details className="inv-more">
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

      <details className="inv-more">
        <summary>Edit categories</summary>
        <p className="muted">Suggested when you edit an item's category. Game items fill their own category automatically. Removing one does not change items that use it.</p>
        <ul className="inv-chips">
          {categories.map((c) => (
            <li key={c} style={catStyle(c)}>
              <span className="inv-swatch" aria-hidden="true" />
              {c}
              <button type="button" aria-label={`Remove category ${c}`} onClick={() => setCategories(categories.filter((x) => x !== c))}>×</button>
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
