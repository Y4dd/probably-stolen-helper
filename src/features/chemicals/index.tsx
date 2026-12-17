import { Fragment, useId, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { inventoryAmounts, isEntry, listText, migrateList, runsFor, shoppingList, type ListEntry } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'
import Extraction, { MakeSteps } from './Extraction'
import { chainFor } from './chain'
import './chemicals.css'

// Read-only peek at a key: useLocalStorage would write it back.
function readKey(key: string): unknown {
  try {
    const raw = localStorage.getItem(key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

const host = (url: string) => {
  try { return new URL(url, location.href).hostname } catch { return url }
}

const blank = (): Recipe => ({
  id: crypto.randomUUID(), name: '', machine: '', ingredients: [{ name: '', amount: 0, unit: 'ml' }],
  outputPerRun: 1, outputUnit: 'item', time: '', sources: [], unverified: true, notes: '',
})

export default function Chemicals() {
  const [stored, setRecipes] = useLocalStorage<Recipe[]>('chemicals:recipes', SEED_RECIPES)
  const recipes = Array.isArray(stored) ? stored : SEED_RECIPES // guard against a corrupt saved value
  // Wave 1 kept one recipe in chemicals:selected / chemicals:target; the list replaces them.
  const [initialList] = useState(() =>
    migrateList(readKey('chemicals:list'), readKey('chemicals:selected'), readKey('chemicals:target'), recipes))
  const [savedList, setList] = useLocalStorage<ListEntry[]>('chemicals:list', initialList)
  const list = (Array.isArray(savedList) ? savedList : []).filter(isEntry).filter((e) => recipes.some((r) => r.id === e.recipeId))
  // Typed amounts you have; they win over Inventory. Same key and shape as wave 1 (null = not typed).
  const [savedOnHand, setOnHand] = useLocalStorage<Record<string, number | null>>('chemicals:onHand', {})
  const onHand = savedOnHand && typeof savedOnHand === 'object' ? savedOnHand : {}
  const [inventory] = useState(() => inventoryAmounts(readKey('inventory:items'))) // tabs remount on switch
  const [addId, setAddId] = useState(recipes[0]?.id ?? '')
  const [addCount, setAddCount] = useState(1)
  const [copied, setCopied] = useState<'' | 'ok' | 'failed'>('')
  const [draft, setDraft] = useState<Recipe | null>(null)
  const ids = useId()

  const rows = shoppingList(recipes, list, inventory, onHand)
  const text = listText(rows, (n) => !!chainFor(n))
  const byId = (id: string) => recipes.find((r) => r.id === id)

  function addRecipe(id: string, count: number) {
    setList(list.some((x) => x.recipeId === id)
      ? list.map((x) => (x.recipeId === id ? { ...x, count: (x.count > 0 ? x.count : 0) + count } : x))
      : [...list, { recipeId: id, count }])
    setCopied('')
  }
  function add(e: React.FormEvent) {
    e.preventDefault()
    const id = (byId(addId) ?? recipes[0])?.id
    if (!id || !(addCount > 0)) return
    addRecipe(id, addCount)
    setAddCount(1)
  }
  function setCount(id: string, count: number) {
    setList(list.map((x) => (x.recipeId === id ? { ...x, count } : x)))
    setCopied('')
  }
  function setHave(name: string, value: number) {
    const next = { ...onHand }
    if (Number.isFinite(value)) next[name] = value
    else delete next[name] // blank: back to the Inventory amount
    setOnHand(next)
    setCopied('')
  }
  function copy() {
    navigator.clipboard.writeText(text).then(() => setCopied('ok'), () => setCopied('failed'))
  }
  function save(r: Recipe) {
    setRecipes(recipes.some((x) => x.id === r.id) ? recipes.map((x) => (x.id === r.id ? r : x)) : [...recipes, r])
    setDraft(null)
  }
  function remove(r: Recipe) {
    if (confirm(`Delete recipe "${r.name}"?`)) setRecipes(recipes.filter((x) => x.id !== r.id))
  }
  function reset() {
    if (confirm('Replace all recipes with the starter set? Your own recipes will be lost.')) setRecipes(SEED_RECIPES)
  }

  return (
    <div className="chemicals">
      <h2>Chemicals: what do I need to buy?</h2>
      <p className="muted">Add what you want to make; the shopping list subtracts what you already have.</p>

      <section aria-labelledby={`${ids}-make`}>
        <h3 id={`${ids}-make`}>What do you want to make?</h3>
        {list.length === 0 && recipes.length > 0 && (
          <div className="chemicals-chips" role="group" aria-label="Suggestions">
            <span className="muted">Try:</span>
            {recipes.slice(0, 4).map((r) => (
              <button type="button" key={r.id} className="chemicals-chip" onClick={() => addRecipe(r.id, 1)}>
                {r.name || '(unnamed)'}
              </button>
            ))}
          </div>
        )}
        {list.length > 0 && (
          <ul className="chemicals-list">
            {list.map((entry) => {
              const r = byId(entry.recipeId)!
              const runs = runsFor(entry.count, r.outputPerRun)
              const made = runs * r.outputPerRun
              return (
                <li key={r.id}>
                  <input type="number" min="0" step="1" aria-label={`How many ${r.name}`}
                    value={Number.isFinite(entry.count) ? entry.count : ''}
                    onChange={(e) => setCount(r.id, e.target.valueAsNumber)} />
                  <span>
                    {r.name || '(unnamed)'}
                    {r.unverified && <> <span className="sticker tone-unverified" title="Check the numbers in game">unverified</span></>}
                    {runs > 0 && made !== entry.count && (
                      <span className="muted"> ({runs} run{runs === 1 ? '' : 's'}, makes {made})</span>
                    )}
                  </span>
                  <button type="button" className="chemicals-x" onClick={() => setList(list.filter((x) => x !== entry))}
                    aria-label={`Remove ${r.name}`}>×</button>
                </li>
              )
            })}
          </ul>
        )}
        {recipes.length > 0 ? (
          <form className="chemicals-row" onSubmit={add}>
            <label>
              Add{' '}
              <select value={byId(addId) ? addId : recipes[0].id} onChange={(e) => setAddId(e.target.value)}>
                {recipes.map((r) => <option key={r.id} value={r.id}>{r.name || '(unnamed)'}</option>)}
              </select>
            </label>
            <label>
              How many <input type="number" min="1" step="1" value={Number.isFinite(addCount) ? addCount : ''}
                onChange={(e) => setAddCount(e.target.valueAsNumber)} />
            </label>
            <button type="submit">Add to list</button>
          </form>
        ) : (
          <p>No recipes. Add one under Edit recipes below.</p>
        )}
      </section>

      <section aria-labelledby={`${ids}-buy`}>
        <h3 id={`${ids}-buy`}>Shopping list</h3>
        {rows.length === 0 ? (
          <p className="muted">Add something above to see what you need.</p>
        ) : (
          <>
            <table className="chemicals-table">
              <thead>
                <tr><th scope="col">Ingredient</th><th scope="col">Need</th><th scope="col">Have</th><th scope="col">To buy</th></tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const chain = row.unit === 'ml' ? chainFor(row.name) : undefined
                  return (
                    <Fragment key={`${row.name}|${row.unit}`}>
                      <tr>
                        <th scope="row">{row.name}</th>
                        <td>{row.needed} {row.unit}</td>
                        <td>
                          <input type="number" min="0" step="any" aria-label={`${row.name} you have (${row.unit})`}
                            value={row.overridden ? row.onHand : ''} placeholder={String(row.inventory ?? 0)}
                            onChange={(e) => setHave(row.name, e.target.valueAsNumber)} />
                          <span className="chemicals-source chemicals-tag">
                            {row.overridden ? 'typed by you'
                              : row.inventory !== null ? <a href="#inventory">{row.inventory} from Inventory</a>
                              : 'not in Inventory'}
                          </span>
                        </td>
                        <td className={row.short > 0 ? 'chemicals-short' : 'chemicals-ok'}>
                          {row.short > 0 ? `${row.short} ${row.unit}${chain ? ' to make' : ''}` : <span className="sticker tone-ok">enough</span>}
                        </td>
                      </tr>
                      {chain && row.short > 0 && (
                        <tr className="chemicals-chain-row">
                          <td colSpan={4}><MakeSteps name={row.name} chain={chain} extractMl={row.short} /></td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
            <div className="chemicals-row">
              <button type="button" onClick={copy}>Copy shopping list</button>
              <span role="status" className="muted">
                {copied === 'ok' ? 'Copied.' : copied === 'failed' ? 'Copy was blocked: select the text below.' : ''}
              </span>
            </div>
            {copied === 'failed' && (
              <textarea className="chemicals-block" readOnly rows={rows.length + 1} value={text} aria-label="Shopping list text"
                onFocus={(e) => e.target.select()} />
            )}
          </>
        )}
      </section>

      <Extraction />

      <details className="chemicals-more">
        <summary>Edit recipes</summary>
        <table className="chemicals-table">
          <thead><tr><th scope="col">Recipe</th><th scope="col">Inputs per run</th><th scope="col"><span className="chemicals-sr">Actions</span></th></tr></thead>
          <tbody>
            {recipes.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  {r.name || '(unnamed)'}{r.unverified && <> <span className="sticker tone-unverified">unverified</span></>}
                  <div className="chemicals-tag">{r.machine || '(no machine)'}, makes {r.outputPerRun} {r.outputUnit}{r.time ? `, ${r.time}` : ''}</div>
                </th>
                <td>{r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}</td>
                <td className="chemicals-actions">
                  <button type="button" onClick={() => setDraft(structuredClone(r))} aria-label={`Edit ${r.name}`}>Edit</button>
                  <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="chemicals-row">
          <button type="button" onClick={() => setDraft(blank())}>New recipe</button>
          <button type="button" onClick={reset}>Reset to starter recipes</button>
        </div>
        {draft && <Editor key={draft.id} initial={draft} onSave={save} onCancel={() => setDraft(null)} />}
      </details>

      <details className="chemicals-more">
        <summary>How this works / sources</summary>
        <ul>
          <li>Amounts are the minimum the Chem Finisher needs per item; the share of the main chemical decides the purity grade.</li>
          <li>
            Have comes from your <a href="#inventory">Inventory</a>, matched by name. Type a number to use your own amount
            instead; clear it to go back to the Inventory amount.
          </li>
          <li>Extracts you make yourself show a "How to make it" chain sized from what you still need. Mush amounts are estimates.</li>
        </ul>
        <dl className="chemicals-sources">
          {recipes.map((r) => (
            <div key={r.id}>
              <dt>{r.name || '(unnamed)'}{r.unverified && <> <span className="sticker tone-unverified">unverified</span></>}</dt>
              <dd className="muted">
                {r.notes}{r.notes && r.sources.length > 0 && ' '}
                {r.sources.length === 0 && !r.notes && 'No source.'}
                {r.sources.map((s, i) => (
                  <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{host(s)}</a></span>
                ))}
              </dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  )
}

function Editor({ initial, onSave, onCancel }: { initial: Recipe; onSave: (r: Recipe) => void; onCancel: () => void }) {
  const [r, setR] = useState(initial)
  const [sources, setSources] = useState(initial.sources.join('\n'))
  const [error, setError] = useState('')
  const set = (patch: Partial<Recipe>) => setR({ ...r, ...patch })
  const setIng = (i: number, patch: Partial<Recipe['ingredients'][number]>) =>
    set({ ingredients: r.ingredients.map((x, j) => (j === i ? { ...x, ...patch } : x)) })

  function submit(e: React.FormEvent) {
    e.preventDefault()
    const ingredients = r.ingredients.map((i) => ({ ...i, name: i.name.trim() }))
    if (!r.name.trim()) return setError('Give the recipe a name.')
    if (!(r.outputPerRun > 0)) return setError('Output per run must be more than 0.')
    if (ingredients.length === 0 || ingredients.some((i) => !i.name || !(i.amount > 0)))
      return setError('Every ingredient needs a name and an amount above 0.')
    if (new Set(ingredients.map((i) => i.name)).size !== ingredients.length) return setError('Ingredient names must be different.')
    onSave({ ...r, name: r.name.trim(), ingredients, sources: sources.split(/\s+/).filter(Boolean) })
  }

  return (
    <form className="chemicals-editor" onSubmit={submit} aria-label="Edit recipe">
      <h3>{initial.name ? `Edit ${initial.name}` : 'New recipe'}</h3>
      <div className="chemicals-row">
        <label>Name <input autoFocus value={r.name} onChange={(e) => set({ name: e.target.value })} required /></label>
        <label>Machine <input value={r.machine} onChange={(e) => set({ machine: e.target.value })} /></label>
      </div>
      <div className="chemicals-row">
        <label>Output per run <input type="number" min="0" step="any" value={Number.isFinite(r.outputPerRun) ? r.outputPerRun : ''}
          onChange={(e) => set({ outputPerRun: e.target.valueAsNumber })} /></label>
        <label>Output unit <input value={r.outputUnit} onChange={(e) => set({ outputUnit: e.target.value })} /></label>
        <label>Time per run <input value={r.time} placeholder="unknown" onChange={(e) => set({ time: e.target.value })} /></label>
      </div>
      <fieldset>
        <legend>Ingredients per run</legend>
        {r.ingredients.map((ing, i) => (
          <div className="chemicals-row" key={i}>
            <label>Name <input value={ing.name} onChange={(e) => setIng(i, { name: e.target.value })} /></label>
            <label>Amount <input type="number" min="0" step="any" value={Number.isFinite(ing.amount) ? ing.amount : ''}
              onChange={(e) => setIng(i, { amount: e.target.valueAsNumber })} /></label>
            <label>Unit <input className="chemicals-unit" value={ing.unit} onChange={(e) => setIng(i, { unit: e.target.value })} /></label>
            <button type="button" onClick={() => set({ ingredients: r.ingredients.filter((_, j) => j !== i) })}
              aria-label={`Remove ingredient ${ing.name || i + 1}`}>Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ ingredients: [...r.ingredients, { name: '', amount: 0, unit: 'ml' }] })}>
          Add ingredient
        </button>
      </fieldset>
      <label className="chemicals-block">Source URLs (one per line)
        <textarea rows={2} value={sources} onChange={(e) => setSources(e.target.value)} /></label>
      <label className="chemicals-block">Notes <textarea rows={2} value={r.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <label><input type="checkbox" checked={r.unverified} onChange={(e) => set({ unverified: e.target.checked })} /> Unverified</label>
      {error && <p role="alert" className="chemicals-short">{error}</p>}
      <div className="chemicals-row">
        <button type="submit">Save recipe</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
