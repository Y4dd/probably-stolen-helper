import { useId, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { plan } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'
import './chemicals.css'

const blank = (): Recipe => ({
  id: crypto.randomUUID(), name: '', machine: '', ingredients: [{ name: '', amount: 0, unit: 'ml' }],
  outputPerRun: 1, outputUnit: 'item', time: '', sources: [], unverified: true, notes: '',
})

export default function Chemicals() {
  const [stored, setRecipes] = useLocalStorage<Recipe[]>('chemicals:recipes', SEED_RECIPES)
  const recipes = Array.isArray(stored) ? stored : SEED_RECIPES // guard against a corrupt saved value
  const [selectedId, setSelectedId] = useLocalStorage('chemicals:selected', SEED_RECIPES[0].id)
  const [target, setTarget] = useLocalStorage('chemicals:target', 1)
  const [onHand, setOnHand] = useLocalStorage<Record<string, number>>('chemicals:onHand', {})
  const [draft, setDraft] = useState<Recipe | null>(null)
  const ids = useId()

  const recipe = recipes.find((r) => r.id === selectedId) ?? recipes[0]
  const result = recipe ? plan(recipe, target, onHand) : null

  function save(r: Recipe) {
    setRecipes(recipes.some((x) => x.id === r.id) ? recipes.map((x) => (x.id === r.id ? r : x)) : [...recipes, r])
    setSelectedId(r.id)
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
      <h2>Chemicals</h2>
      <p className="muted">
        Pick a recipe and how many you want. Amounts are minimums: the purity grade depends on the share of the
        main chemical in the container.
      </p>

      {recipe && result ? (
        <section aria-labelledby={`${ids}-calc`}>
          <h3 id={`${ids}-calc`}>Calculator</h3>
          <div className="chemicals-row">
            <label>
              Recipe{' '}
              <select value={recipe.id} onChange={(e) => setSelectedId(e.target.value)}>
                {recipes.map((r) => (
                  <option key={r.id} value={r.id}>{r.name || '(unnamed)'}{r.unverified ? ' (unverified)' : ''}</option>
                ))}
              </select>
            </label>
            <label>
              Target output ({recipe.outputUnit}){' '}
              <input type="number" min="0" step="any" value={Number.isFinite(target) ? target : ''}
                onChange={(e) => setTarget(e.target.valueAsNumber)} />
            </label>
          </div>
          <p>
            <strong>{result.runs}</strong> machine run{result.runs === 1 ? '' : 's'} on {recipe.machine || '(no machine)'}{' '}
            → {result.made} {recipe.outputUnit} ({recipe.outputPerRun} per run{recipe.time ? `, ${recipe.time} each` : ''}).
            {recipe.unverified && <span className="chemicals-warn"> Unverified recipe: check the numbers in game.</span>}
          </p>
          <table className="chemicals-table">
            <thead>
              <tr><th scope="col">Ingredient</th><th scope="col">Per run</th><th scope="col">Needed (min)</th><th scope="col">On hand</th><th scope="col">Short</th></tr>
            </thead>
            <tbody>
              {result.rows.map((row) => (
                <tr key={row.name}>
                  <th scope="row">{row.name}</th>
                  <td>{row.perRun} {row.unit}</td>
                  <td>{row.needed} {row.unit}</td>
                  <td>
                    <input type="number" min="0" step="any" aria-label={`${row.name} on hand (${row.unit})`}
                      value={onHand[row.name] ?? ''}
                      onChange={(e) => setOnHand({ ...onHand, [row.name]: e.target.valueAsNumber })} />
                  </td>
                  <td className={row.short > 0 ? 'chemicals-short' : 'chemicals-ok'}>
                    {row.short > 0 ? `${row.short} ${row.unit}` : 'enough'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {recipe.notes && <p className="muted">{recipe.notes}</p>}
          {recipe.sources.length > 0 && (
            <p className="muted">Sources: {recipe.sources.map((s, i) => (
              <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{new URL(s, location.href).hostname}</a></span>
            ))}</p>
          )}
        </section>
      ) : (
        <p>No recipes yet. Add one below.</p>
      )}

      <section aria-labelledby={`${ids}-list`}>
        <h3 id={`${ids}-list`}>Recipes</h3>
        <table className="chemicals-table">
          <thead><tr><th scope="col">Name</th><th scope="col">Machine</th><th scope="col">Inputs per run</th><th scope="col">Output</th><th scope="col"><span className="chemicals-sr">Actions</span></th></tr></thead>
          <tbody>
            {recipes.map((r) => (
              <tr key={r.id}>
                <th scope="row">{r.name || '(unnamed)'}{r.unverified && <span className="chemicals-warn"> unverified</span>}</th>
                <td>{r.machine}</td>
                <td>{r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}</td>
                <td>{r.outputPerRun} {r.outputUnit}</td>
                <td className="chemicals-actions">
                  <button type="button" onClick={() => setDraft(structuredClone(r))} aria-label={`Edit ${r.name}`}>Edit</button>
                  <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="chemicals-row">
          <button type="button" onClick={() => setDraft(blank())}>Add recipe</button>
          <button type="button" onClick={reset}>Reset to starter set</button>
        </div>
      </section>

      {draft && <Editor key={draft.id} initial={draft} onSave={save} onCancel={() => setDraft(null)} />}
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
        <label>Name <input value={r.name} onChange={(e) => set({ name: e.target.value })} required /></label>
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
