import { useState, type FormEvent } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import {
  DEFAULT_CATEGORIES,
  DEFAULT_LOCATIONS,
  filterAndSort,
  newId,
  parseCsv,
  parseJson,
  toCsv,
  toJson,
  totals,
  validateItem,
  type Item,
  type SortKey,
} from './inventory'
import './inventory.css'

type Draft = Record<'name' | 'category' | 'quantity' | 'unitCost' | 'unitValue' | 'location' | 'notes', string>
const emptyDraft: Draft = { name: '', category: '', quantity: '1', unitCost: '', unitValue: '', location: '', notes: '' }
const money = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 })

const columns: { key: SortKey; label: string; numeric?: boolean }[] = [
  { key: 'name', label: 'Name' },
  { key: 'category', label: 'Category' },
  { key: 'quantity', label: 'Qty', numeric: true },
  { key: 'unitCost', label: 'Unit cost', numeric: true },
  { key: 'unitValue', label: 'Est. value', numeric: true },
  { key: 'profit', label: 'Profit', numeric: true },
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

export default function Inventory() {
  const [items, setItems] = useLocalStorage<Item[]>('inventory:items', [])
  const [categories, setCategories] = useLocalStorage<string[]>('inventory:categories', DEFAULT_CATEGORIES)
  const [draft, setDraft] = useState<Draft>(emptyDraft)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formErrors, setFormErrors] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; asc: boolean }>({ key: 'name', asc: true })
  const [replaceOnImport, setReplaceOnImport] = useState(false)
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [newCategory, setNewCategory] = useState('')

  // Include categories that items use even if removed from the list, so the filter and form never hide them.
  const allCategories = [...new Set([...categories, ...items.map((it) => it.category).filter(Boolean)])]
  const activeCategory = allCategories.includes(category) ? category : ''
  const shown = filterAndSort(items, query, activeCategory, sort.key, sort.asc)
  const all = totals(items)
  const view = totals(shown)
  const filtered = shown.length !== items.length

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft({ ...draft, [k]: e.target.value })

  function submit(e: FormEvent) {
    e.preventDefault()
    const res = validateItem(draft)
    if ('errors' in res) return setFormErrors(res.errors)
    setFormErrors([])
    if (editingId) setItems(items.map((it) => (it.id === editingId ? { ...res.item, id: editingId } : it)))
    else setItems([...items, { ...res.item, id: newId() }])
    setEditingId(null)
    setDraft(emptyDraft)
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft(emptyDraft)
    setFormErrors([])
  }

  function edit(it: Item) {
    setEditingId(it.id)
    setFormErrors([])
    setDraft({ ...it, quantity: String(it.quantity), unitCost: String(it.unitCost), unitValue: String(it.unitValue) })
    document.getElementById('inventory-name')?.focus()
  }

  function remove(it: Item) {
    if (!confirm(`Delete "${it.name}"?`)) return
    setItems(items.filter((x) => x.id !== it.id))
    if (editingId === it.id) cancelEdit()
  }

  async function importFile(file: File) {
    const text = await file.text()
    const res = file.name.toLowerCase().endsWith('.json') ? parseJson(text) : parseCsv(text)
    if ('error' in res) return setImportMsg({ ok: false, text: res.error })
    if (replaceOnImport && items.length && !confirm(`Replace all ${items.length} items with ${res.items.length} imported items?`)) return
    const added = res.items.map((it) => ({ ...it, id: newId() }))
    setItems(replaceOnImport ? added : [...items, ...added])
    if (replaceOnImport) cancelEdit()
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
      <p className="muted">Track what you own, what it cost and what it is worth. Saved in this browser.</p>

      <section aria-labelledby="inventory-totals-h" className="inventory-totals">
        <h3 id="inventory-totals-h" className="inventory-visually-hidden">Totals</h3>
        <dl>
          <div><dt>Items</dt><dd>{all.count} <span className="muted">({all.lines} lines)</span></dd></div>
          <div><dt>Total cost</dt><dd>{money(all.cost)}</dd></div>
          <div><dt>Total value</dt><dd>{money(all.value)}</dd></div>
          <div><dt>Potential profit</dt><dd className={all.profit < 0 ? 'inventory-neg' : ''}>{money(all.profit)}</dd></div>
        </dl>
      </section>

      <form onSubmit={submit} className="inventory-form" aria-labelledby="inventory-form-h">
        <h3 id="inventory-form-h">{editingId ? 'Edit item' : 'Add item'}</h3>
        <label>Name<input id="inventory-name" value={draft.name} onChange={set('name')} required /></label>
        <label>Category
          <select value={draft.category} onChange={set('category')}>
            <option value="">(none)</option>
            {allCategories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>Quantity<input type="number" min="0" step="1" value={draft.quantity} onChange={set('quantity')} required /></label>
        <label>Unit cost paid<input type="number" min="0" step="any" value={draft.unitCost} onChange={set('unitCost')} /></label>
        <label>Estimated value (each)<input type="number" min="0" step="any" value={draft.unitValue} onChange={set('unitValue')} /></label>
        <label>Location<input list="inventory-locations" value={draft.location} onChange={set('location')} /></label>
        <datalist id="inventory-locations">
          {[...new Set([...DEFAULT_LOCATIONS, ...items.map((it) => it.location).filter(Boolean)])].map((l) => <option key={l} value={l} />)}
        </datalist>
        <label className="inventory-wide">Notes<textarea value={draft.notes} onChange={set('notes')} rows={2} /></label>
        {formErrors.length > 0 && <p role="alert" className="inventory-error inventory-wide">{formErrors.join('; ')}</p>}
        <div className="inventory-wide inventory-row">
          <button type="submit">{editingId ? 'Save changes' : 'Add item'}</button>
          {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
        </div>
      </form>

      <div className="inventory-row inventory-toolbar">
        <label>Search<input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="name, location, notes" /></label>
        <label>Category
          <select value={activeCategory} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {allCategories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>

      {items.length === 0 ? (
        <p className="muted">No items yet. Add one above or import a file below.</p>
      ) : (
        <div className="inventory-scroll">
          <table className="inventory-table">
            <caption className="inventory-visually-hidden">Inventory items, sorted by {sort.key} {sort.asc ? 'ascending' : 'descending'}</caption>
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} scope="col" className={c.numeric ? 'inventory-num' : ''}
                    aria-sort={sort.key === c.key ? (sort.asc ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => sortBy(c.key)}>
                      {c.label}{sort.key === c.key ? (sort.asc ? ' ▲' : ' ▼') : ''}
                    </button>
                  </th>
                ))}
                <th scope="col">Notes</th>
                <th scope="col"><span className="inventory-visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((it) => {
                const profit = it.quantity * (it.unitValue - it.unitCost)
                return (
                  <tr key={it.id}>
                    <th scope="row">{it.name}</th>
                    <td>{it.category}</td>
                    <td className="inventory-num">{it.quantity}</td>
                    <td className="inventory-num">{money(it.unitCost)}</td>
                    <td className="inventory-num">{money(it.unitValue)}</td>
                    <td className={`inventory-num${profit < 0 ? ' inventory-neg' : ''}`}>{money(profit)}</td>
                    <td>{it.location}</td>
                    <td className="inventory-notes">{it.notes}</td>
                    <td className="inventory-actions">
                      <button type="button" onClick={() => edit(it)} aria-label={`Edit ${it.name}`}>Edit</button>
                      <button type="button" onClick={() => remove(it)} aria-label={`Delete ${it.name}`}>Delete</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            {filtered && (
              <tfoot>
                <tr>
                  <th scope="row">Shown ({shown.length})</th>
                  <td />
                  <td className="inventory-num">{view.count}</td>
                  <td className="inventory-num">{money(view.cost)}</td>
                  <td className="inventory-num">{money(view.value)}</td>
                  <td className="inventory-num">{money(view.profit)}</td>
                  <td colSpan={3} className="muted">cost and value are totals</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      <section aria-labelledby="inventory-io-h">
        <h3 id="inventory-io-h">Export and import</h3>
        <div className="inventory-row">
          <button type="button" disabled={!items.length} onClick={() => download('inventory.json', toJson(items), 'application/json')}>Export JSON</button>
          <button type="button" disabled={!items.length} onClick={() => download('inventory.csv', toCsv(items), 'text/csv')}>Export CSV</button>
          <label>Import file (.json or .csv)
            <input type="file" accept=".json,.csv,application/json,text/csv"
              onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importFile(f) }} />
          </label>
          <label className="inventory-check">
            <input type="checkbox" checked={replaceOnImport} onChange={(e) => setReplaceOnImport(e.target.checked)} />
            Replace existing items (otherwise add to them)
          </label>
        </div>
        <p className="muted">CSV columns: name, category, quantity, unitCost, unitValue, location, notes. Only name and quantity are required. A file with any bad row is rejected whole and your list is left untouched.</p>
        {importMsg && <p role="status" className={importMsg.ok ? '' : 'inventory-error'}>{importMsg.text}</p>}
      </section>

      <section aria-labelledby="inventory-cat-h">
        <h3 id="inventory-cat-h">Categories</h3>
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
        <p className="muted">Removing a category does not change items that use it.</p>
      </section>
    </div>
  )
}
