import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { inventoryAmounts, isEntry, listText, migrateList, runsFor, shoppingList, type ListEntry, type ShopRow } from './calc'
import { SEED_RECIPES, type Recipe } from './recipes'
import Extraction, { MakeSteps } from './Extraction'
import { CHAINS, chainBuys, rowChain, type ChainBuy } from './chain'
import { Icon } from '../../lib/Icon'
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
// "have" and "make"). The same colour in the recipe list, the shopping list and the steps.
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

const swatch = (color: string) => <i className="swatch" style={{ '--swatch': color } as CSSProperties} aria-hidden="true" />
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

/** A figure that tints for a moment when its value changes, so the eye finds what a tap just altered. */
function Amount({ value, children }: { value: string | number; children: ReactNode }) {
  const [seen, setSeen] = useState({ value, changed: false })
  if (seen.value !== value) setSeen({ value, changed: true })
  return <b key={value} className={seen.changed ? 'chem-flash' : undefined}>{children}</b>
}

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
  const [cleared, setCleared] = useState<ListEntry[] | null>(null) // the list before Clear, for Undo
  const [draft, setDraft] = useState<Recipe | null>(null)
  const ids = useId()

  // phones: the shopping list sits below the recipes, so a bar above the tab bar shows the count and jumps there
  const shopRef = useRef<HTMLElement>(null)
  const [shopInView, setShopInView] = useState(true)
  useEffect(() => {
    const el = shopRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    // the bottom margin leaves out the strip behind the phone tab bar and the action bar
    const io = new IntersectionObserver(([e]) => setShopInView(e.isIntersecting), { rootMargin: '0px 0px -130px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const rows = shoppingList(recipes, list, inventory, onHand)
  const extraBuy = chainBuys(rows)
  const text = listText(rows, (r) => !!rowChain(r), extraBuy.map((b) => b.line))
  const recipeColor = (id: string) => {
    const i = recipes.findIndex((r) => r.id === id)
    return RECIPE_COLORS[id] ?? SPARE_COLORS[Math.max(0, i) % SPARE_COLORS.length]
  }
  const ingredientColor = (name: string) =>
    recipeColor(recipes.find((r) => r.ingredients.some((i) => i.name === name))?.id ?? '')

  function change(next: ListEntry[]) {
    setList(next)
    setCopied('')
    setCleared(null)
  }
  const addRecipe = (id: string) => change(list.some((x) => x.recipeId === id)
    ? list.map((x) => (x.recipeId === id ? { ...x, count: (x.count > 0 ? x.count : 0) + 1 } : x))
    : [...list, { recipeId: id, count: 1 }])
  const setCount = (id: string, count: number) => change(list.map((x) => (x.recipeId === id ? { ...x, count } : x)))
  function clearList() {
    const before = list
    change([])
    setCleared(before)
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
  const scrollTo = (el: Element | null | undefined) =>
    el?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' })
  function toCalculator() {
    const calc = document.getElementById(`${ids}-calc`)
    calc?.querySelector('input')?.focus({ preventScroll: true })
    scrollTo(calc)
  }

  const buy = rows.filter((r) => r.short > 0 && !rowChain(r))
  const make = rows.filter((r) => r.short > 0 && rowChain(r))
  const enough = rows.filter((r) => r.short <= 0)
  const buyCount = buy.length + extraBuy.length
  const counts = (
    <>
      <b className={buyCount ? 'tone-warn' : 'tone-ok'}>{buyCount}</b> to buy
      {make.length > 0 && <>, <b className="tone-info">{make.length}</b> to make</>}
    </>
  )

  function shopRow(row: ShopRow, tone: 'warn' | 'info' | 'ok') {
    return (
      <li key={`${row.name}|${row.unit}`} className="row chem-item">
        <span className="chem-item-name">
          {swatch(ingredientColor(row.name))}<span>{row.name}</span>
          <span className="fine">
            need {row.needed} {row.unit}
            {row.overridden ? ', have typed by you'
              : row.inventory !== null && <>, {row.inventory} in <a href="#inventory">Inventory</a></>}
          </span>
        </span>
        <input type="number" min="0" step="any" inputMode="decimal" aria-label={`${row.name} you have (${row.unit})`}
          value={row.overridden ? row.onHand : ''} placeholder={row.inventory === null ? '0' : String(row.inventory)}
          onChange={(e) => setHave(row.name, e.target.valueAsNumber)} />
        <span className={`chem-amt tone-${tone}`}>
          {tone === 'ok' ? <span className="sticker tone-ok">enough</span> : <><Amount value={row.short}>{row.short}</Amount> {row.unit}</>}
        </span>
      </li>
    )
  }
  function chainRow(b: ChainBuy) {
    const first = b.forName.split(', ')[0]
    const span = b.min === b.max ? `${b.min}` : `${b.min}–${b.max}`
    return (
      <li key={`${b.name}|${b.unit}`} className="row chem-item">
        <span className="chem-item-name">
          {swatch(ingredientColor(first))}<span>{b.name}</span>
          <span className="fine">
            {b.unit === 'ml' ? '' : `Enough to blend into this much mush; guides give no cap count. `}For {b.forName}.
          </span>
        </span>
        <span className="chem-amt is-wide tone-warn"><Amount value={span}>{span}</Amount> {b.unit === 'ml' ? 'ml' : 'ml mush'}</span>
      </li>
    )
  }
  // "not in Inventory" once per group instead of on every row
  const unmatched = (group: ShopRow[]) => group.some((r) => r.inventory === null && !r.overridden) && (
    <span className="fine">{group.every((r) => r.inventory === null && !r.overridden) ? 'Not' : 'Some not'} in Inventory: type what you have</span>
  )
  // a group's head row; it carries the column labels, which CSS shows on the first group only
  const groupHead = (tone: 'warn' | 'info' | 'ok', title: string, note?: ReactNode) => (
    <h3 className="chem-group">
      <span className="chem-group-what"><span className={`sticker tone-${tone}${tone === 'ok' ? '' : ' is-filled'}`}>{title}</span>{note}</span>
      <span className="label" aria-hidden="true">Have</span>
      <span className="label" aria-hidden="true">Still need</span>
    </h3>
  )

  return (
    <div className="chemicals stack">
      <h2 className="visually-hidden">Chemicals</h2>

      <div className={`split is-left chem-split${rows.length === 0 ? ' is-empty' : ''}`} style={{ '--aside': '380px' } as CSSProperties}>
        <aside className="split-aside">
          <section className="win chem-pick" aria-labelledby={`${ids}-make`}>
            <div className="win-title">
              <span id={`${ids}-make`}>What to make</span>
              <span className="win-meta">
                {list.length > 0 && <>{list.length} on the list</>}
                {/* one button for both, so keyboard focus survives the swap */}
                {(list.length > 0 || cleared) && (
                  <button type="button" className="quiet chem-clear" onClick={list.length > 0 ? clearList : () => change(cleared!)}>
                    {list.length > 0 ? 'Clear' : 'Undo clear'}
                  </button>
                )}
              </span>
            </div>
            <div className="win-body is-flush">
              {recipes.length > 0 ? (
                <ul className="rows chem-recipes" aria-label="Recipes">
                  {recipes.map((r) => {
                    const on = list.find((x) => x.recipeId === r.id)
                    const name = r.name || '(unnamed)'
                    const n = on && Number.isFinite(on.count) ? on.count : 0
                    const runs = on ? runsFor(on.count, r.outputPerRun) : 0
                    const made = runs * r.outputPerRun
                    const moreId = `${ids}-more-${r.id}`
                    const drop = () => {
                      change(list.filter((x) => x.recipeId !== r.id))
                      document.getElementById(moreId)?.focus() // the minus button is about to go
                    }
                    return (
                      // the whole row adds one for a pointer; the plus button is the keyboard path
                      <li key={r.id} className={`row chem-recipe${on ? ' is-on' : ''}`}
                        onClick={(e) => { if (!(e.target as Element).closest('button, input')) addRecipe(r.id) }}>
                        {swatch(recipeColor(r.id))}
                        <span className="row-main">
                          <span className="chem-recipe-name">
                            {name}
                            {r.unverified && <span className="sticker tone-unverified" title="Check the numbers in game">unverified</span>}
                          </span>
                          <span className="fine">
                            {r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}
                            {runs > 0 && made !== on!.count && <b className="chem-runs"> {runs} run{runs === 1 ? '' : 's'}, makes {made}</b>}
                          </span>
                        </span>
                        <span className="chem-stepper">
                          {on && (
                            <button type="button" onClick={() => (n <= 1 ? drop() : setCount(r.id, n - 1))}
                              aria-label={n <= 1 ? `Remove ${name}` : `One less ${name}`}><Icon name="minus" size={16} /></button>
                          )}
                          {on && (
                            <input type="number" min="0" step="1" inputMode="numeric" aria-label={`How many ${name}`}
                              value={Number.isFinite(on.count) ? on.count : ''}
                              onChange={(e) => setCount(r.id, e.target.valueAsNumber)} />
                          )}
                          <button type="button" id={moreId} onClick={() => addRecipe(r.id)}
                            aria-label={on ? `One more ${name}` : `Add ${name}${r.unverified ? ', unverified' : ''}`}><Icon name="plus" size={16} /></button>
                        </span>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="empty">
                  <p>No recipes</p>
                  <p className="muted">Add one under Edit recipes below.</p>
                </div>
              )}
              <p className="fine chem-pick-foot">
                <button type="button" className="chem-link" onClick={toCalculator}>Already have mush? Work out the alcohol</button>
              </p>
            </div>
          </section>
        </aside>

        <div className="stack chem-main">
          <section className="win chem-shop" aria-labelledby={`${ids}-buy`} ref={shopRef}>
            <div className="win-title">
              <span id={`${ids}-buy`}>Shopping list</span>
              {rows.length > 0 && <span className="win-meta">{counts}</span>}
            </div>
            {rows.length === 0 ? (
              <div className="win-body">
                <div className="empty is-dashed">
                  <p>Nothing on the list yet</p>
                  <p className="muted">Add a recipe and this fills in with amounts.</p>
                  <ul className="chem-legend" aria-hidden="true">
                    <li><span className="sticker tone-warn">To buy</span><span className="fine">What the shops sell</span></li>
                    <li><span className="sticker tone-info">To make</span><span className="fine">Extracts you cook yourself, with steps</span></li>
                    <li><span className="sticker tone-ok">Already have</span><span className="fine">From your Inventory, or type it</span></li>
                  </ul>
                </div>
              </div>
            ) : (
              <div className="win-body is-flush">
                {buyCount > 0 && (
                  <>
                    {groupHead('warn', 'To buy', unmatched(buy))}
                    <ul className="rows">{buy.map((r) => shopRow(r, 'warn'))}{extraBuy.map(chainRow)}</ul>
                  </>
                )}
                {make.length > 0 && (
                  <>
                    {groupHead('info', 'To make', <><span className="fine">steps below</span>{unmatched(make)}</>)}
                    <ul className="rows">{make.map((r) => shopRow(r, 'info'))}</ul>
                  </>
                )}
                {enough.length > 0 && (
                  <>
                    {groupHead('ok', 'Already have')}
                    <ul className="rows">{enough.map((r) => shopRow(r, 'ok'))}</ul>
                  </>
                )}
                <div className="chem-foot">
                  <button type="button" className="primary" onClick={copy}>
                    {copied === 'ok' ? <><Icon name="check" size={16} /> Copied</> : 'Copy shopping list'}
                  </button>
                  <span role="status" className="fine">
                    {copied === 'failed' ? 'Copy was blocked: select the text below.'
                      : buyCount === 0 && make.length === 0 ? 'You have everything for this list.' : ''}
                  </span>
                  {copied === 'failed' && (
                    <textarea readOnly rows={text.split('\n').length + 1} value={text} aria-label="Shopping list text"
                      onFocus={(e) => e.target.select()} />
                  )}
                </div>
              </div>
            )}
          </section>

          {make.map((row) => (
            <MakeSteps key={row.name} name={row.name} chain={rowChain(row)!} extractMl={row.short} color={ingredientColor(row.name)} />
          ))}
        </div>
      </div>

      {list.length > 0 && !shopInView && (
        <div className="action-bar">
          <span className="chem-counts">{counts}</span>
          <button type="button" onClick={() => scrollTo(shopRef.current)}>See list</button>
        </div>
      )}

      {/* a steps window for the same extract already lists these sources */}
      <Extraction id={`${ids}-calc`} sources={!make.some((r) => rowChain(r) === CHAINS['dream cap extract'])} />

      <div className={list.length > 0 ? 'chem-folds has-action-bar' : 'chem-folds'}>
        <details className="disclosure">
          <summary>Edit recipes</summary>
          <ul className="rows chem-edit-list">
            {recipes.map((r) => (
              <li key={r.id} className="row">
                <span className="row-main">
                  <span className="chem-recipe-name">
                    {swatch(recipeColor(r.id))}{r.name || '(unnamed)'}
                    {r.unverified && <span className="sticker tone-unverified">unverified</span>}
                  </span>
                  <span className="fine">
                    {r.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`).join(', ')}. {r.machine || '(no machine)'}, makes{' '}
                    {r.outputPerRun} {r.outputUnit}{r.time ? `, ${r.time}` : ''}
                  </span>
                </span>
                <span className="row-end chem-actions">
                  <button type="button" className="quiet" onClick={() => setDraft(structuredClone(r))} aria-label={`Edit ${r.name}`}>Edit</button>
                  <button type="button" className="danger" onClick={() => remove(r)} aria-label={`Delete ${r.name}`}>Delete</button>
                </span>
              </li>
            ))}
          </ul>
          <div className="toolbar chem-edit-bar">
            <button type="button" onClick={() => setDraft(blank())}>New recipe</button>
            <button type="button" className="quiet" onClick={reset}>Reset to starter recipes</button>
          </div>
          {draft && <Editor key={draft.id} initial={draft} onSave={save} onCancel={() => setDraft(null)} />}
        </details>

        <details className="disclosure">
          <summary>How this works / sources</summary>
          <ul>
            <li>Amounts are the minimum the Chem Finisher needs per item; the share of the main chemical decides the purity grade.</li>
            <li>
              Have comes from your <a href="#inventory">Inventory</a>, matched by name. Type a number to use your own amount
              instead; clear it to go back to the Inventory amount.
            </li>
            <li>Extracts you make yourself get a "How to make" window sized from what you still need. Mush amounts are estimates.</li>
            <li>Each recipe keeps its colour in the recipe list, the shopping list and the steps, so you can see which recipe needs what.</li>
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
        <label className="field"><span>Name</span><input autoFocus value={r.name} onChange={(e) => set({ name: e.target.value })} required /></label>
        <label className="field"><span>Machine</span><input value={r.machine} onChange={(e) => set({ machine: e.target.value })} /></label>
      </div>
      <div className="chem-row">
        <label className="field"><span>Output per run</span><input type="number" min="0" step="any" value={Number.isFinite(r.outputPerRun) ? r.outputPerRun : ''}
          onChange={(e) => set({ outputPerRun: e.target.valueAsNumber })} /></label>
        <label className="field"><span>Output unit</span><input value={r.outputUnit} onChange={(e) => set({ outputUnit: e.target.value })} /></label>
        <label className="field"><span>Time per run</span><input value={r.time} placeholder="unknown" onChange={(e) => set({ time: e.target.value })} /></label>
      </div>
      <fieldset>
        <legend>Ingredients per run</legend>
        {r.ingredients.map((ing, i) => (
          <div className="chem-row" key={i}>
            <label className="field"><span>Name</span><input value={ing.name} onChange={(e) => setIng(i, { name: e.target.value })} /></label>
            <label className="field"><span>Amount</span><input type="number" min="0" step="any" value={Number.isFinite(ing.amount) ? ing.amount : ''}
              onChange={(e) => setIng(i, { amount: e.target.valueAsNumber })} /></label>
            <label className="field"><span>Unit</span><input className="chem-unit" value={ing.unit} onChange={(e) => setIng(i, { unit: e.target.value })} /></label>
            <button type="button" onClick={() => set({ ingredients: r.ingredients.filter((_, j) => j !== i) })}
              aria-label={`Remove ingredient ${ing.name || i + 1}`} className="quiet">Remove</button>
          </div>
        ))}
        <button type="button" onClick={() => set({ ingredients: [...r.ingredients, { name: '', amount: 0, unit: 'ml' }] })}>
          Add ingredient
        </button>
      </fieldset>
      <label className="field"><span>Source URLs (one per line)</span>
        <textarea rows={2} value={sources} onChange={(e) => setSources(e.target.value)} /></label>
      <label className="field"><span>Notes</span><textarea rows={2} value={r.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
      <label><input type="checkbox" checked={r.unverified} onChange={(e) => set({ unverified: e.target.checked })} /> Unverified</label>
      {error && <p role="alert" className="chem-error">{error}</p>}
      <div className="chem-row">
        <button type="submit">Save recipe</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
