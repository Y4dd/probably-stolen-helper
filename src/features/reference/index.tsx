import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Category, Entry, SourceKey, Stat, StatKey } from './data'
import {
  applyOverrides,
  CATEGORY_COLOR,
  filterEntries,
  MACHINE_CATEGORIES,
  overrideKey,
  parseFootprint,
  queryFromHash,
  searchGuides,
  TYPES,
} from './search'
import type { Overrides } from './search'
import './reference.css'

// Shown on the card face as labelled values; the rest (what it does, notes) sit behind the details toggle.
const FACE_STATS: StatKey[] = ['footprint', 'cost', 'power', 'obtain']
const SHAPE_PX = 7

const catStyle = (c: Category) => ({ '--cat': CATEGORY_COLOR[c] }) as CSSProperties
// "Bloxodes wiki: Machines (...)" reads as "Bloxodes wiki" on the card; the full title is the link's tooltip.
const sourceName = (k: SourceKey) => SOURCES[k].title.split(':')[0]

function Tags({ stat }: { stat: Stat }) {
  if (stat.edited) return <> <span className="sticker tone-info">your edit</span></>
  if (stat.unverified) return <> <span className="sticker tone-unverified">unverified</span></>
  return null
}

// A tiny drawing of the footprint in inventory cells, like the Bay's part chips.
function Shape({ value }: { value: string }) {
  const fp = parseFootprint(value)
  if (!fp) return null
  return (
    <span
      className="ref-shape"
      style={{ width: fp.w * SHAPE_PX + 1, height: fp.h * SHAPE_PX + 1, '--px': `${SHAPE_PX}px` } as CSSProperties}
      aria-hidden="true"
    />
  )
}

function Card({
  entry,
  overrides,
  setOverrides,
  onReset,
}: {
  entry: Entry
  overrides: Overrides
  setOverrides: (fn: (o: Overrides) => Overrides) => void
  onReset: (entry: Entry) => void
}) {
  const [draft, setDraft] = useState<Record<StatKey, string> | null>(null)
  const hasEdits = STAT_KEYS.some((k) => overrideKey(entry.id, k) in overrides)
  const notes = Object.values(entry.stats).map((s) => s?.note ?? '').join(' ')
  // Also link sources cited inside conflict notes.
  const srcKeys = [
    ...new Set([
      entry.src,
      ...Object.values(entry.stats).map((s) => s!.src),
      ...(Object.keys(SOURCES) as SourceKey[]).filter((k) => notes.includes(k)),
    ]),
  ]
  // Return focus to the Edit button after closing the editor, so keyboard users keep their place.
  const refocus = useRef(false)
  const close = () => {
    refocus.current = true
    setDraft(null)
  }

  const startEdit = () =>
    setDraft(Object.fromEntries(STAT_KEYS.map((k) => [k, entry.stats[k]?.value ?? ''])) as Record<StatKey, string>)

  const save = () => {
    if (!draft) return
    setOverrides((o) => {
      const next = { ...o }
      for (const k of STAT_KEYS) {
        const key = overrideKey(entry.id, k)
        const v = draft[k].trim()
        const original = ENTRIES.find((e) => e.id === entry.id)?.stats[k]?.value ?? ''
        if (v && v !== original) next[key] = v
        else delete next[key] // blank or unchanged: fall back to the sourced value
      }
      return next
    })
    close()
  }

  const face = FACE_STATS.filter((k) => entry.stats[k])
  const output = entry.stats.output
  const noted = STAT_KEYS.filter((k) => entry.stats[k]?.note && !entry.stats[k]!.edited)

  return (
    <li className="win ref-card" style={catStyle(entry.category)}>
      <div className="win-title ref-card-title">
        <h4>{entry.name}</h4>
      </div>
      <div className="win-body ref-card-body">
        <p className="ref-desc">{entry.description}</p>
        {face.length > 0 && (
          <dl className="ref-stats">
            {face.map((k) => {
              const s = entry.stats[k]!
              return (
                <div key={k} className={`ref-stat ref-stat-${k}`}>
                  <dt>{STAT_LABELS[k]}</dt>
                  <dd>
                    {k === 'footprint' && <Shape value={s.value} />}
                    <span>
                      {s.value}
                      <Tags stat={s} />
                    </span>
                  </dd>
                </div>
              )
            })}
          </dl>
        )}
        <details className="ref-more">
          <summary>{output ? 'What it does, notes, corrections' : 'Notes and corrections'}</summary>
          {draft ? (
            <form
              className="ref-edit"
              onSubmit={(e) => {
                e.preventDefault()
                save()
              }}
              onKeyDown={(e) => e.key === 'Escape' && close()}
            >
              {STAT_KEYS.map((k, i) => (
                <label key={k}>
                  {STAT_LABELS[k]}
                  <input autoFocus={i === 0} value={draft[k]} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} />
                </label>
              ))}
              <p className="ref-muted">Leave a field blank to use the sourced value. Saved in this browser only.</p>
              <div className="ref-actions">
                <button type="submit">Save</button>
                <button type="button" onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <>
              {output && (
                <dl className="ref-stats">
                  <div className="ref-stat ref-stat-output">
                    <dt>{STAT_LABELS.output}</dt>
                    <dd>
                      <span>
                        {output.value}
                        <Tags stat={output} />
                      </span>
                    </dd>
                  </div>
                </dl>
              )}
              {noted.length > 0 && (
                <ul className="ref-notes">
                  {noted.map((k) => (
                    <li key={k}>
                      <b>{STAT_LABELS[k]}:</b> {entry.stats[k]!.note}
                    </li>
                  ))}
                </ul>
              )}
              <div className="ref-actions">
                <button
                  type="button"
                  onClick={startEdit}
                  aria-label={`Correct values for ${entry.name}`}
                  ref={(el) => {
                    if (el && refocus.current) {
                      refocus.current = false
                      el.focus()
                    }
                  }}
                >
                  Correct a value
                </button>
                {hasEdits && (
                  <button type="button" onClick={() => onReset(entry)} aria-label={`Undo my edits to ${entry.name}`}>
                    Use sourced values
                  </button>
                )}
              </div>
            </>
          )}
        </details>
        <p className="ref-srcs">
          {srcKeys.length > 1 ? 'Sources' : 'Source'}:{' '}
          {srcKeys.map((s, i) => (
            <span key={s}>
              {i > 0 && ', '}
              <a href={SOURCES[s].url} target="_blank" rel="noreferrer" title={SOURCES[s].title}>
                {sourceName(s)}
              </a>
            </span>
          ))}
        </p>
      </div>
    </li>
  )
}

// Item, vendor and salvage chips stand for a one-category Type; older saves may hold the Type name instead.
const ONE_CAT_TYPE: Partial<Record<string, Category>> = { Items: 'Item', Vendors: 'Vendor', Salvage: 'Salvage' }
const OTHER_CATS = CATEGORIES.filter((c) => !(MACHINE_CATEGORIES as readonly string[]).includes(c))
const count = (cats: readonly string[]) => ENTRIES.filter((e) => cats.includes(e.category)).length

function Chip({
  value,
  text,
  n,
  pressed,
  cat,
  onChange,
}: {
  value: string
  text: string
  n: number
  pressed: boolean
  cat?: Category
  onChange: (v: string) => void
}) {
  return (
    <button
      type="button"
      className={cat ? 'ref-chip' : 'ref-chip is-neutral'}
      style={cat ? catStyle(cat) : undefined}
      aria-pressed={pressed}
      onClick={() => onChange(value)}
    >
      {text} <span className="ref-chip-n">{n}</span>
    </button>
  )
}

export default function Reference() {
  const [query, setQuery] = useLocalStorage('reference:query', '')
  // '' (all), a Type name, or one machine category; older saves hold a single category and still work.
  const [filter, setFilter] = useLocalStorage('reference:category', '')
  const [overrides, setOverrides] = useLocalStorage<Overrides>('reference:overrides', {})
  // One-step undo for "Use sourced values", the only action here that throws data away.
  const [undo, setUndo] = useState<{ name: string; prev: Overrides } | null>(null)

  // A deep link (#reference?q=...) beats whatever was stored, on mount and when the header search changes it later.
  useEffect(() => {
    const apply = () => {
      const q = queryFromHash(window.location.hash)
      if (q === null) return
      setQuery(q)
      setFilter('')
    }
    apply()
    window.addEventListener('hashchange', apply)
    return () => window.removeEventListener('hashchange', apply)
  }, [setQuery, setFilter])

  const shown = useMemo(
    () => filterEntries(applyOverrides(ENTRIES, overrides), query, filter),
    [overrides, query, filter],
  )
  const groups = CATEGORIES.map((c) => [c, shown.filter((e) => e.category === c)] as const).filter(([, es]) => es.length)
  const guides = useMemo(() => searchGuides(query), [query])
  const chipValue = ONE_CAT_TYPE[filter] ?? filter
  // On phones the chips are one sideways-scrolling row: keep the pressed one in view, e.g. after a reload.
  const chipsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const row = chipsRef.current
    const on = row?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (row && on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2
  }, [chipValue])

  const reset = (entry: Entry) => {
    setUndo({ name: entry.name, prev: overrides })
    setOverrides((o) => {
      const next = { ...o }
      for (const k of STAT_KEYS) delete next[overrideKey(entry.id, k)]
      return next
    })
  }

  const clear = () => {
    setQuery('')
    setFilter('')
  }

  return (
    <div className="ref">
      <h2>Reference</h2>
      <p className="ref-intro">Machines, items, vendors and salvage from community guides, every value with its source.</p>

      <section className="win ref-finder" aria-label="Search and filter">
        <div className="win-body">
          <input
            type="search"
            className="ref-search"
            aria-label="Search the reference"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: water, PowerBloc, dream cap, 3 x 3"
          />
          <div className="ref-chips" role="group" aria-label="Category" ref={chipsRef}>
            <Chip value="" text="All" n={ENTRIES.length} pressed={!filter} onChange={setFilter} />
            <Chip value="Machines" text="All machines" n={count(TYPES.Machines)} pressed={filter === 'Machines'} onChange={setFilter} />
            {[...MACHINE_CATEGORIES, ...OTHER_CATS].map((c) => (
              <Chip key={c} value={c} text={c} n={count([c])} cat={c} pressed={chipValue === c} onChange={setFilter} />
            ))}
          </div>
          <p role="status" className="ref-count">
            {shown.length === ENTRIES.length ? (
              <>
                <b>{shown.length}</b> entries
              </>
            ) : (
              <>
                <b>{shown.length}</b> of {ENTRIES.length} entries
              </>
            )}
            {guides.length > 0 && ` · ${guides.length} in Chemicals`}
            {undo && (
              <>
                {' '}
                · Restored sourced values for {undo.name}.{' '}
                <button
                  type="button"
                  className="ref-link"
                  onClick={() => {
                    setOverrides(() => undo.prev)
                    setUndo(null)
                  }}
                >
                  Undo
                </button>
              </>
            )}
            {(query || filter) && (
              <>
                {' '}
                <button type="button" className="ref-link" onClick={clear}>
                  Clear search
                </button>
              </>
            )}
          </p>
        </div>
      </section>

      {guides.length > 0 && (
        <section className="win ref-guides" aria-labelledby="ref-guides-h">
          <h3 className="win-title" id="ref-guides-h">
            <span>Recipes and how-tos</span>
            <span className="win-meta">on the Chemicals tab</span>
          </h3>
          <ul className="win-body">
            {guides.map((g) => (
              <li key={g.id}>
                <a href={g.href}>{g.title}</a>
                <p className="ref-desc">{g.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {shown.length === 0
        ? guides.length === 0 && (
            <p className="ref-empty">
              Nothing matches. Try other words, or <a href="#chemicals">Chemicals</a> for recipes.
            </p>
          )
        : groups.map(([c, es]) => (
            <section key={c} className="ref-group" style={catStyle(c)} aria-labelledby={`ref-g-${CATEGORIES.indexOf(c)}`}>
              <h3 className="ref-group-h" id={`ref-g-${CATEGORIES.indexOf(c)}`}>
                <span className="ref-group-tag">{c}</span>
                <span className="ref-group-n">{es.length}</span>
              </h3>
              <ul className="ref-list">
                {es.map((e) => (
                  <Card key={e.id} entry={e} overrides={overrides} setOverrides={setOverrides} onReset={reset} />
                ))}
              </ul>
            </section>
          ))}

      <details className="ref-about">
        <summary>How this works / sources</summary>
        <p className="ref-muted">
          Collected from community guides. Footprints are inventory cells (width x height); power is kJ per night unless
          stated. Values change between patches: anything marked unverified has sources that disagree. Open an entry to see
          its notes or correct a value for yourself (saved in this browser).
        </p>
        <ul>
          {Object.entries(SOURCES).map(([k, s]) => (
            <li key={k}>
              <strong>{k}</strong>:{' '}
              <a href={s.url} target="_blank" rel="noreferrer">
                {s.title}
              </a>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
