import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATALOG, findCatalogItem, searchCatalog } from './catalog'
import {
  addOrMerge,
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATIONS,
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

const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'quantity', label: 'Qty', numeric: true },
  { key: 'unitValue', label: 'Worth each', numeric: true },
  { key: 'location', label: 'Location' },
]

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

// The one primary action: type or pick a game item, press Enter.
function AddBox({ onAdd, trackMoney, onMoney }: {
  onAdd: (raw: Record<string, string>) => string | null
  trackMoney: boolean
  onMoney: (on: boolean) => void
}) {
  const id = useId()
  const [text, setText] = useState('')
  const [qty, setQty] = useState('1')
  const [cost, setCost] = useState('')
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [error, setError] = useState('')
  const matches = open ? searchCatalog(CATALOG, text) : []
  const known = findCatalogItem(CATALOG, text)

  function pick(name: string) {
    setText(name)
    setOpen(false)
    setActive(-1)
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setOpen(true)
      const n = matches.length
      if (n) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1))
    } else if (e.key === 'Enter' && open && active >= 0 && matches[active]) {
      e.preventDefault() // pick the highlighted suggestion; the next Enter adds it
      pick(matches[active].name)
    } else if (e.key === 'Escape') setOpen(false)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const err = onAdd({ name: text, category: known?.category ?? '', quantity: qty,
      unitCost: trackMoney ? cost : '', unitValue: trackMoney ? value : '' })
    setError(err ?? '')
    if (err) return
    setText('')
    setQty('1')
    setCost('')
    setValue('')
    setOpen(false)
  }

  return (
    <form onSubmit={submit} className="inventory-add" aria-label="Add item">
      <div className="inventory-combo">
        <label htmlFor={`${id}-name`}>Item</label>
        <input
          id={`${id}-name`}
          role="combobox"
          aria-expanded={matches.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 && matches[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          placeholder="Start typing, e.g. PowerBloc"
          value={text}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(-1) }}
          onKeyDown={onKey}
          onBlur={() => setOpen(false)}
        />
        <ul id={`${id}-list`} role="listbox" aria-label="Game items" className="inventory-suggest" hidden={!matches.length}>
          {matches.map((m, i) => (
            <li key={m.name} id={`${id}-opt-${i}`} role="option" aria-selected={i === active}
              onMouseDown={(e) => { e.preventDefault(); pick(m.name) }}>
              {m.name} <span className="muted">{m.category}</span>
            </li>
          ))}
        </ul>
        <span className="inventory-hint muted" aria-live="polite">
          {text.trim() ? (known ? `Category: ${known.category}` : 'Not in the game list: added as typed') : ' '}
        </span>
      </div>
      <label className="inventory-small">Qty<input type="number" min="0" step="1" value={qty} onChange={(e) => setQty(e.target.value)} /></label>
      {trackMoney && <>
        <label className="inventory-small">Paid each
          <input type="number" placeholder="optional" min="0" step="any" value={cost} onChange={(e) => setCost(e.target.value)} /></label>
        <label className="inventory-small">Worth each
          <input type="number" placeholder="optional" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      </>}
      <button type="submit" className="inventory-primary">Add</button>
      <label className="inventory-check inventory-wide inventory-money-toggle">
        <input type="checkbox" checked={trackMoney} onChange={(e) => onMoney(e.target.checked)} />
        Track money (what you paid and what things are worth)
      </label>
      {error && <p role="alert" className="inventory-error inventory-wide">{error}</p>}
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
      <button type="button" className="inventory-cell" aria-label={`${label}: ${value === '' ? 'empty' : value}. Edit`}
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
      <input autoFocus aria-label={label} className="inventory-cell-input" list={list}
        type={numeric ? 'number' : 'text'} min={numeric ? 0 : undefined} step={numeric ? 'any' : undefined}
        value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') save()
          else if (e.key === 'Escape') {
            closing.current = true
            setDraft(null)
          }
        }} />
      {error && <span role="alert" className="inventory-error">{error}</span>}
    </>
  )
}

export default function Inventory() {
  const [items, setItems] = useLocalStorage<Item[]>('inventory:items', [])
  const [categories, setCategories] = useLocalStorage<string[]>('inventory:categories', DEFAULT_CATEGORIES)
  const [query, setQuery] = useState('')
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
  const shown = filterAndSort(items, query, '', sortKey, sort.asc)
  const all = totals(items)
  const view = totals(shown)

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

  return (
    <div className="inventory">
      <h2>Inventory</h2>
      <p className="muted inventory-intro">What you own, saved in this browser.</p>

      <AddBox onAdd={add} trackMoney={trackMoney} onMoney={setMoneyChoice} />

      <p role="status" className="inventory-undo">
        {undo && <>{undo.text} <button type="button" onClick={() => { setItems(undo.prev); setUndo(null) }}>Undo</button></>}
      </p>

      {items.length === 0 ? (
        <p className="muted inventory-empty">Nothing here yet. Add an item above, or use Load my save at the top of the page.</p>
      ) : (
        <>
          <div className="inventory-row inventory-toolbar">
            <p className="inventory-summary">
              <strong>{all.count}</strong> {all.count === 1 ? 'item' : 'items'} in {all.lines} {all.lines === 1 ? 'line' : 'lines'}
              {trackMoney && <>
                {' '}· worth <strong>{money(all.value)}</strong> · paid {money(all.cost)} · profit{' '}
                <span className={all.profit < 0 ? 'inventory-neg' : ''}>{money(all.profit)}</span>
              </>}
              {shown.length !== items.length &&
                <span className="muted"> (showing {shown.length} lines{trackMoney && `, worth ${money(view.value)}`})</span>}
            </p>
            <label className="inventory-filter">
              <span className="inventory-visually-hidden">Filter the list</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter…" />
            </label>
          </div>
          <datalist id="inventory-locations">{locations.map((l) => <option key={l} value={l} />)}</datalist>
          <datalist id="inventory-categories">{allCategories.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="inventory-scroll">
            <table className="inventory-table">
              <caption className="inventory-visually-hidden">
                Inventory items, sorted by {sortKey} {sort.asc ? 'ascending' : 'descending'}. Click a name for more details.
              </caption>
              <thead>
                <tr>
                  {cols.map((c) => (
                    <th key={c.key} scope="col" className={c.numeric ? 'inventory-num' : ''}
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
                    <tr key={it.id} className={expanded ? 'inventory-open' : ''}>
                      <th scope="row">
                        <button type="button" className="inventory-expand" aria-expanded={expanded}
                          aria-controls={`inventory-more-${it.id}`} onClick={() => setOpen(expanded ? null : it.id)}>
                          <span aria-hidden="true">{expanded ? '▾' : '▸'}</span> {it.name}
                        </button>
                      </th>
                      <td className="inventory-num inventory-qty">
                        <button type="button" aria-label={`One fewer ${it.name}`} disabled={it.quantity <= 0}
                          onClick={() => update(it, 'quantity', it.quantity - 1)}>−</button>
                        <EditCell value={it.quantity} label={`Quantity of ${it.name}`} onSave={(v) => update(it, 'quantity', v)} />
                        <button type="button" aria-label={`One more ${it.name}`}
                          onClick={() => update(it, 'quantity', it.quantity + 1)}>+</button>
                      </td>
                      {trackMoney && (
                        <td className="inventory-num">
                          <EditCell value={it.unitValue || ''} numeric label={`Worth each of ${it.name}`}
                            onSave={(v) => update(it, 'unitValue', v)} />
                        </td>
                      )}
                      <td>
                        <EditCell value={it.location} list="inventory-locations" label={`Location of ${it.name}`}
                          onSave={(v) => update(it, 'location', v)} />
                      </td>
                    </tr>,
                    expanded && (
                      <tr key={`${it.id}-more`} id={`inventory-more-${it.id}`} className="inventory-details">
                        <td colSpan={cols.length}>
                          <dl>
                            <div><dt>Name</dt><dd><EditCell value={it.name} label="Name" onSave={(v) => update(it, 'name', v)} /></dd></div>
                            <div><dt>Category</dt><dd><EditCell value={it.category} list="inventory-categories" label={`Category of ${it.name}`}
                              onSave={(v) => update(it, 'category', v)} /></dd></div>
                            {trackMoney && <>
                              <div><dt>Paid each</dt><dd><EditCell value={it.unitCost || ''} numeric label={`Paid each for ${it.name}`}
                                onSave={(v) => update(it, 'unitCost', v)} /></dd></div>
                              <div><dt>Profit (all)</dt><dd className={profit < 0 ? 'inventory-neg' : ''}>{money(profit)}</dd></div>
                            </>}
                            <div className="inventory-wide"><dt>Notes</dt><dd><EditCell value={it.notes} label={`Notes for ${it.name}`}
                              onSave={(v) => update(it, 'notes', v)} /></dd></div>
                          </dl>
                          <button type="button" className="inventory-delete" onClick={() => remove(it)}>Delete {it.name}</button>
                        </td>
                      </tr>
                    ),
                  ]
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      <details className="inventory-more inventory-io">
        <summary>Import / export</summary>
        <div className="inventory-row">
          <button type="button" disabled={!items.length} onClick={() => download('inventory.json', toJson(items), 'application/json')}>Export JSON</button>
          <button type="button" disabled={!items.length} onClick={() => download('inventory.csv', toCsv(items), 'text/csv')}>Export CSV</button>
          <label>Import file (.json or .csv)
            <input type="file" accept=".json,.csv,application/json,text/csv"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
          </label>
          <label className="inventory-check">
            <input type="checkbox" checked={replaceOnImport} onChange={(e) => setReplaceOnImport(e.target.checked)} />
            Replace my list (otherwise add to it)
          </label>
        </div>
        <p className="muted">CSV columns: name, category, quantity, unitCost, unitValue, location, notes. Only name and quantity are required. A file with any bad row is rejected whole and your list is left untouched.</p>
        {importMsg && <p role="status" className={importMsg.ok ? '' : 'inventory-error'}>{importMsg.text}</p>}
      </details>

      <details className="inventory-more inventory-categories">
        <summary>Edit categories</summary>
        <p className="muted">Suggested when you edit an item's category. Game items fill their own category automatically. Removing one does not change items that use it.</p>
        <ul className="inventory-chips">
          {categories.map((c) => (
            <li key={c}>
              {c}
              <button type="button" aria-label={`Remove category ${c}`} onClick={() => setCategories(categories.filter((x) => x !== c))}>×</button>
            </li>
          ))}
        </ul>
        <form onSubmit={addCategory} className="inventory-row">
          <label>New category<input value={newCategory} onChange={(e) => setNewCategory(e.target.value)} /></label>
          <button type="submit">Add category</button>
          <button type="button" onClick={() => setCategories(DEFAULT_CATEGORIES)}>Reset to defaults</button>
        </form>
      </details>
    </div>
  )
}
