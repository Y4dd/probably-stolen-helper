import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { inventoryAmounts, isEntry, listText, migrateList, runsFor, shoppingList, type ListEntry, type ShopRow } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'
import Extraction, { MakeSteps } from './Extraction'
import { chainBuys, rowChain, type ChainBuy } from './chain'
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

// One fixed colour per starter recipe, spread round the hue wheel (green and teal are left out: they mean
// "have" and "make"). Bright fills take dark --ink text. Same colour in the picker, your list and the shopping list.
const RECIPE_COLORS: Record<string, string> = {
  'dream-dust': '#62a8ff', // blue
  'nightmare-dust': '#b49cff', // violet
  'caffeine-pill': '#e0a77a', // coffee tan
  'zyanide-pill': '#a9b6c4', // steel
  'birth-control-pill': '#ff7eb6', // pink
  'phanta-pill': '#ff8a65', // coral
  'nomore-injector': '#e6eaee', // clinical white
  gunpowder: '#d9c84a', // sulphur yellow
}
// recipes you add yourself cycle through these
const SPARE_COLORS = ['#62a8ff', '#d9c84a', '#ff7eb6', '#b49cff', '#ff8a65', '#a9b6c4', '#e0a77a', '#e6eaee']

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
  const [copied, setCopied] = useState<'' | 'ok' | 'failed'>('')
  const [draft, setDraft] = useState<Recipe | null>(null)
  const ids = useId()

  const shopRef = useRef<HTMLElement>(null)
  const calcRef = useRef<HTMLDivElement>(null)
  const [shopInView, setShopInView] = useState(true)
  useEffect(() => {
    const el = shopRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // the bottom margin leaves out the strip behind the phone tab bar and the jump bar
    const io = new IntersectionObserver(([e]) => setShopInView(e.isIntersecting), { rootMargin: '0px 0px -130px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const rows = shoppingList(recipes, list, inventory, onHand)
  const extraBuy = chainBuys(rows)
  const text = listText(rows, (r) => !!rowChain(r), extraBuy.map((b) => b.line))
  const byId = (id: string) => recipes.find((r) => r.id === id)
  const recipeColor = (id: string) => {
    const i = recipes.findIndex((r) => r.id === id)
    return RECIPE_COLORS[id] ?? SPARE_COLORS[Math.max(0, i) % SPARE_COLORS.length]
  }
  const ingredientColor = (name: string) =>
    recipeColor(recipes.find((r) => r.ingredients.some((i) => i.name === name))?.id ?? '')

  function addRecipe(id: string, count: number) {
    setList(list.some((x) => x.recipeId === id)
      ? list.map((x) => (x.recipeId === id ? { ...x, count: (x.count > 0 ? x.count : 0) + count } : x))
      : [...list, { recipeId: id, count }])
    setCopied('')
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

  const buy = rows.filter((r) => r.short > 0 && !rowChain(r))
  const make = rows.filter((r) => r.short > 0 && rowChain(r))
  const enough = rows.filter((r) => r.short <= 0)
  const buyCount = buy.length + extraBuy.length
  const swatch = (color: string) => <i className="chem-sw" style={{ '--c': color } as CSSProperties} aria-hidden="true" />

  function shopRow(row: ShopRow, tone: 'warn' | 'info' | 'ok') {
    return (
      <li key={`${row.name}|${row.unit}`} className={`chem-item is-${tone}`}>
        <span className="chem-item-name">
          <span>{swatch(ingredientColor(row.name))}{row.name}</span>
          <span className="chem-fine">need {row.needed} {row.unit}</span>
        </span>
        <span className="chem-item-amt">
          {tone === 'ok' ? <span className="sticker tone-ok">enough</span> : <><b>{row.short}</b> {row.unit}</>}
        </span>
        <span className="chem-item-have">
          <label>
            Have{' '}
            <input type="number" min="0" step="any" aria-label={`${row.name} you have (${row.unit})`}
              value={row.overridden ? row.onHand : ''} placeholder={row.inventory === null ? '0' : String(row.inventory)}
              onChange={(e) => setHave(row.name, e.target.valueAsNumber)} />
          </label>
          {row.overridden ? <span className="chem-fine">typed by you</span>
            : row.inventory !== null && <a className="chem-fine" href="#inventory">{row.inventory} from Inventory</a>}
        </span>
      </li>
    )
  }
  function chainRow(b: ChainBuy) {
    const first = b.forName.split(', ')[0]
    return (
      <li key={`${b.name}|${b.unit}`} className="chem-item is-warn">
        <span className="chem-item-name">
          <span>{swatch(ingredientColor(first))}{b.name}</span>
          <span className="chem-fine">
            {b.unit === 'ml' ? '' : `Enough to blend into this much mush; guides give no cap count. `}For {b.forName}.
          </span>
        </span>
        <span className="chem-item-amt"><b>{b.min === b.max ? b.min : `${b.min}–${b.max}`}</b> {b.unit === 'ml' ? 'ml' : 'ml mush'}</span>
      </li>
    )
  }
  // "not in Inventory" once per group instead of on every row
  const unmatched = (group: ShopRow[]) => group.some((r) => r.inventory === null && !r.overridden) && (
    <span className="chem-fine">{group.every((r) => r.inventory === null && !r.overridden) ? 'Not' : 'Some not'} in Inventory: type what you have</span>
  )

  return (
    <div className="chemicals">
      <h2>Chemicals</h2>
      <p className="muted chem-lead">
        Pick what to make. You get what to buy, what to make yourself, and the steps.
        {/* wide screens already show the alcohol card beside the list, so CSS hides this jump there */}
        {make.length === 0 && <span className="chem-lead-jump">{' '}Already have mush?{' '}
          <button type="button" className="chem-link"
            onClick={() => { calcRef.current?.scrollIntoView({ block: 'start' }); calcRef.current?.focus({ preventScroll: true }) }}>
            Work out the alcohol
          </button></span>}
      </p>

      <div className="chem-work">
        <section className="win" aria-labelledby={`${ids}-make`}>
          <div className="win-title">
            <span id={`${ids}-make`}>1. What to make</span>
            {list.length > 0 && <span className="win-meta">{list.length} on the list</span>}
          </div>
          <div className="win-body">
            {recipes.length > 0 ? (
              <>
                <p className="chem-fine chem-hint">Tap a recipe to add one. Tap again for more.</p>
                <ul className="chem-recipes" aria-label="Recipes">
                  {recipes.map((r) => {
                    const on = list.find((x) => x.recipeId === r.id)
                    return (
                      <li key={r.id}>
                        <button type="button" className={on ? 'is-on' : ''} style={{ '--c': recipeColor(r.id) } as CSSProperties}
                          onClick={() => addRecipe(r.id, 1)} aria-label={`Add one ${r.name || '(unnamed)'}${r.unverified ? ', unverified' : ''}${on?.count ? `, ${on.count} on the list` : ''}`}>
                          <span className="chem-recipe-name">{swatch(recipeColor(r.id))}{r.name || '(unnamed)'}</span>
                          <span className="chem-recipe-ing">{r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}</span>
                          {r.unverified && <span className="sticker tone-unverified" title="Check the numbers in game">unverified</span>}
                          {on && Number.isFinite(on.count) && on.count > 0 && <b className="chem-count" aria-hidden="true">{on.count}</b>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </>
            ) : (
              <p>No recipes. Add one under Edit recipes below.</p>
            )}
            {list.length > 0 && (
              <>
                <div className="chem-sub-row">
                  <h3 className="chem-sub">Your list</h3>
                  <button type="button" className="chem-clear" onClick={() => { setList([]); setCopied('') }}>Clear list</button>
                </div>
                <ul className="chem-queue">
                  {list.map((entry) => {
                    const r = byId(entry.recipeId)!
                    const runs = runsFor(entry.count, r.outputPerRun)
                    const made = runs * r.outputPerRun
                    const n = Number.isFinite(entry.count) ? entry.count : 0
                    const drop = () => { setList(list.filter((x) => x !== entry)); setCopied('') }
                    return (
                      <li key={r.id}>
                        <span className="chem-queue-name">
                          {swatch(recipeColor(r.id))}{r.name || '(unnamed)'}
                          {runs > 0 && made !== entry.count && <span className="chem-fine"> {runs} run{runs === 1 ? '' : 's'}, makes {made}</span>}
                        </span>
                        <span className="chem-stepper">
                          <button type="button" onClick={() => (n <= 1 ? drop() : setCount(r.id, n - 1))}
                            aria-label={n <= 1 ? `Remove ${r.name}` : `One less ${r.name}`}>−</button>
                          <input type="number" min="0" step="1" aria-label={`How many ${r.name}`}
                            value={Number.isFinite(entry.count) ? entry.count : ''}
                            onChange={(e) => setCount(r.id, e.target.valueAsNumber)} />
                          <button type="button" onClick={() => setCount(r.id, n + 1)} aria-label={`One more ${r.name}`}>+</button>
                        </span>
                        <button type="button" className="chem-x" onClick={drop} aria-label={`Remove ${r.name}`}>×</button>
                      </li>
                    )
                  })}
                </ul>
              </>
            )}
          </div>
        </section>

        <section className="win" aria-labelledby={`${ids}-buy`} ref={shopRef}>
          <div className="win-title">
            <span id={`${ids}-buy`}>2. Shopping list</span>
            {rows.length > 0 && (
              <span className="win-meta">
                <b className={buyCount ? 'tone-warn' : 'tone-ok'}>{buyCount}</b> to buy
                {make.length > 0 && <>, <b className="tone-info">{make.length}</b> to make</>}
              </span>
            )}
          </div>
          <div className="win-body">
            {rows.length === 0 ? (
              <>
                <p className="chem-empty">Tap a recipe to fill this in.</p>
                <div className="chem-ghost" aria-hidden="true">
                  <span className="sticker tone-warn">To buy</span><span className="chem-fine">What the shops sell, with amounts</span>
                  <span className="sticker tone-info">To make</span><span className="chem-fine">Extracts you cook yourself, with steps</span>
                  <span className="sticker tone-ok">Already have</span><span className="chem-fine">From your Inventory, or type it</span>
                </div>
              </>
            ) : (
              <>
                {buyCount > 0 && (
                  <div className="chem-group">
                    <h3 className="chem-sub"><span className="sticker tone-warn is-filled">To buy</span>{unmatched(buy)}</h3>
                    <ul className="chem-items">{buy.map((r) => shopRow(r, 'warn'))}{extraBuy.map(chainRow)}</ul>
                  </div>
                )}
                {make.length > 0 && (
                  <div className="chem-group">
                    <h3 className="chem-sub"><span className="sticker tone-info is-filled">To make</span> <span className="chem-fine">steps below</span>{unmatched(make)}</h3>
                    <ul className="chem-items">{make.map((r) => shopRow(r, 'info'))}</ul>
                  </div>
                )}
                {enough.length > 0 && (
                  <div className="chem-group">
                    <h3 className="chem-sub"><span className="sticker tone-ok">Already have</span></h3>
                    <ul className="chem-items">{enough.map((r) => shopRow(r, 'ok'))}</ul>
                  </div>
                )}
                {buyCount === 0 && make.length === 0 && <p className="chem-done">You have everything for this list.</p>}
                <div className="chem-copy">
                  <button type="button" className="primary" onClick={copy}>Copy shopping list</button>
                  <span role="status" className="muted">
                    {copied === 'ok' ? 'Copied.' : copied === 'failed' ? 'Copy was blocked: select the text below.' : ''}
                  </span>
                </div>
                {copied === 'failed' && (
                  <textarea className="chem-block" readOnly rows={text.split('\n').length + 1} value={text} aria-label="Shopping list text"
                    onFocus={(e) => e.target.select()} />
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {list.length > 0 && !shopInView && (
        <button type="button" className="chem-jump" onClick={() => shopRef.current?.scrollIntoView({ block: 'start' })}>
          <span><b className="chem-c-warn">{buyCount}</b> to buy{make.length > 0 && <> · <b className="chem-c-info">{make.length}</b> to make</>}</span>
          <span aria-hidden="true">Shopping list ↓</span>
        </button>
      )}

      {make.map((row, i) => (
        <MakeSteps key={row.name} name={row.name} chain={rowChain(row)!} extractMl={row.short} color={ingredientColor(row.name)}>
          {i === 0 && <Extraction inline />}
        </MakeSteps>
      ))}

      {make.length === 0 && <div ref={calcRef} tabIndex={-1} className="chem-calc"><Extraction /></div>}


      <details className="chem-more">
        <summary>Edit recipes</summary>
        <ul className="chem-edit-list">
          {recipes.map((r) => (
            <li key={r.id}>
              <span>
                {swatch(recipeColor(r.id))}<strong>{r.name || '(unnamed)'}</strong>{r.unverified && <> <span className="sticker tone-unverified">unverified</span></>}
                <span className="chem-fine">
                  {r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}. {r.machine || '(no machine)'}, makes{' '}
                  {r.outputPerRun} {r.outputUnit}{r.time ? `, ${r.time}` : ''}
                </span>
              </span>
              <span className="chem-actions">
                <button type="button" onClick={() => setDraft(structuredClone(r))} aria-label={`Edit ${r.name}`}>Edit</button>
                <button type="button" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}>Delete</button>
              </span>
            </li>
          ))}
        </ul>
        <div className="chem-row">
          <button type="button" onClick={() => setDraft(blank())}>New recipe</button>
          <button type="button" onClick={reset}>Reset to starter recipes</button>
        </div>
        {draft && <Editor key={draft.id} initial={draft} onSave={save} onCancel={() => setDraft(null)} />}
      </details>

      <details className="chem-more">
        <summary>How this works / sources</summary>
        <ul>
          <li>Amounts are the minimum the Chem Finisher needs per item; the share of the main chemical decides the purity grade.</li>
          <li>
            Have comes from your <a href="#inventory">Inventory</a>, matched by name. Type a number to use your own amount
            instead; clear it to go back to the Inventory amount.
          </li>
          <li>Extracts you make yourself get a "How to make" window sized from what you still need. Mush amounts are estimates.</li>
          <li>Each recipe keeps its colour in the picker, the list and the shopping list, so you can see which recipe needs what.</li>
        </ul>
        <dl className="chem-sources">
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
    <form className="chem-editor" onSubmit={submit} aria-label="Edit recipe">
      <h3>{initial.name ? `Edit ${initial.name}` : 'New recipe'}</h3>
      <div className="chem-row">
        <label>Name <input autoFocus value={r.name} onChange={(e) => set({ name: e.target.value })} required /></label>
        <label>Machine <input value={r.machine} onChange={(e) => set({ machine: e.target.value })} /></label>
      </div>
      <div className="chem-row">
        <label>Output per run <input type="number" min="0" step="any" value={Number.isFinite(r.outputPerRun) ? r.outputPerRun : ''}
          onChange={(e) => set({ outputPerRun: e.target.valueAsNumber })} /></label>
        <label>Output unit <input value={r.outputUnit} onChange={(e) => set({ outputUnit: e.target.value })} /></label>
        <label>Time per run <input value={r.time} placeholder="unknown" onChange={(e) => set({ time: e.target.value })} /></label>
      </div>
      <fieldset>
        <legend>Ingredients per run</legend>
        {r.ingredients.map((ing, i) => (
          <div className="chem-row" key={i}>
            <label>Name <input value={ing.name} onChange={(e) => setIng(i, { name: e.target.value })} /></label>
            <label>Amount <input type="number" min="0" step="any" value={Number.isFinite(ing.amount) ? ing.amount : ''}
              onChange={(e) => setIng(i, { amount: e.target.valueAsNumber })} /></label>
            <label>Unit <input className="chem-unit" value={ing.unit} onChange={(e) => setIng(i, { unit: e.target.value })} /></label>
            <button type="button" onClick={() => set({ ingredients: r.ingredients.filter((_, j) => j !== i) })}
              aria-label={`Remove ingredient ${ing.name || i + 1}`}>Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ ingredients: [...r.ingredients, { name: '', amount: 0, unit: 'ml' }] })}>
          Add ingredient
        </button>
      </fieldset>
      <label className="chem-block">Source URLs (one per line)
        <textarea rows={2} value={sources} onChange={(e) => setSources(e.target.value)} /></label>
      <label className="chem-block">Notes <textarea rows={2} value={r.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <label><input type="checkbox" checked={r.unverified} onChange={(e) => set({ unverified: e.target.checked })} /> Unverified</label>
      {error && <p role="alert" className="chem-error">{error}</p>}
      <div className="chem-row">
        <button type="submit">Save recipe</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
