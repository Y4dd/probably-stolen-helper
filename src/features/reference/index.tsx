import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Category, Entry, SourceKey, Stat, StatKey } from './data'
import {
  applyOverrides,
  CATEGORY_COLOR,
  entryColor,
  filterEntries,
  leadFigure,
  MACHINE_CATEGORIES,
  overrideKey,
  parseFootprint,
  queryFromHash,
  searchGuides,
  TYPES,
} from './search'
import type { Overrides } from './search'
import './reference.css'

// The inline stat row on the card face; only energy given is coloured (green), prices stay in text colour.
const ROW_STATS: StatKey[] = ['footprint', 'cost', 'power']
const FIGURE_TONE: Partial<Record<StatKey, string>> = { power: 'tone-ok' }
const SHAPE_PX = 7

const colorStyle = (color: string) => ({ '--cat': color }) as CSSProperties
// "Bloxodes wiki: Machines (...)" reads as "Bloxodes wiki" on the card; the full title is the link's tooltip.
const sourceName = (k: SourceKey) => SOURCES[k].title.split(':')[0]
const sourcedValue = (id: string, k: StatKey) => ENTRIES.find((e) => e.id === id)?.stats[k]?.value

function Tags({ stat, was }: { stat: Stat; was?: string }) {
  if (stat.edited)
    return (
      <>
        {' '}
        <span className="sticker tone-info" title={was ? `Sourced value: ${was}` : 'No sourced value'}>
          your edit
        </span>
        {was && (
          <>
            {' '}
            <s className="ref-was">
              <span className="visually-hidden">sourced value </span>
              {was}
            </s>
          </>
        )}
      </>
    )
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

function StatValue({ k, stat }: { k: StatKey; stat: Stat }) {
  const value = k === 'footprint' ? stat.value.replace(/^(\d+)\s*x\s*(\d+)/i, '$1 × $2') : stat.value
  const lead = k === 'footprint' ? null : leadFigure(value)
  return (
    <>
      {k === 'footprint' && <Shape value={stat.value} />}
      <span>
        {lead ? (
          <>
            <b className={`ref-fig ${FIGURE_TONE[k] ?? ''}`}>{lead[0]}</b>
            {lead[1]}
          </>
        ) : (
          <span className={k === 'footprint' ? 'ref-fig' : undefined}>{value}</span>
        )}
      </span>
    </>
  )
}

function Card({
  entry,
  showCategory,
  overrides,
  setOverrides,
  onReset,
  undo,
}: {
  entry: Entry
  showCategory: boolean
  overrides: Overrides
  setOverrides: (fn: (o: Overrides) => Overrides) => void
  onReset: (entry: Entry) => void
  undo: (() => void) | null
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
  // Return focus to "Correct a value" after the editor closes or a reset, so keyboard users keep their place.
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
        const original = sourcedValue(entry.id, k) ?? ''
        if (v && v !== original) next[key] = v
        else delete next[key] // blank or unchanged: fall back to the sourced value
      }
      return next
    })
    close()
  }

  const row = ROW_STATS.filter((k) => entry.stats[k])
  const { output, obtain } = entry.stats
  const noted = STAT_KEYS.filter((k) => entry.stats[k]?.note && !entry.stats[k]!.edited)
  const tags = (k: StatKey) => <Tags stat={entry.stats[k]!} was={sourcedValue(entry.id, k)} />

  return (
    <li className="win ref-card" style={colorStyle(entryColor(entry))}>
      <div className="win-title ref-card-title">
        <span className="ref-swatch" aria-hidden="true" />
        <h4>{entry.name}</h4>
        {showCategory && <span className="ref-card-cat">{entry.category}</span>}
      </div>
      <div className="win-body ref-card-body">
        <p className="ref-desc">{entry.description}</p>
        {row.length > 0 && (
          <dl className="ref-stats">
            {row.map((k) => (
              <div key={k} className={`ref-stat ref-stat-${k}`}>
                <dt>{STAT_LABELS[k]}</dt>
                <dd>
                  <StatValue k={k} stat={entry.stats[k]!} />
                  {tags(k)}
                </dd>
              </div>
            ))}
          </dl>
        )}
        {output && (
          <p className="ref-does">
            <span className="ref-label">Does</span> {output.value}
            {tags('output')}
          </p>
        )}
        <details className="ref-more">
          <summary>Notes and corrections</summary>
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
              {noted.length > 0 ? (
                <ul className="ref-notes">
                  {noted.map((k) => (
                    <li key={k}>
                      <b>{STAT_LABELS[k]}:</b> {entry.stats[k]!.note}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="ref-muted ref-nonotes">Sources agree on every value here.</p>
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
                  <button
                    type="button"
                    onClick={() => {
                      refocus.current = true
                      onReset(entry)
                    }}
                    aria-label={`Undo my edits to ${entry.name}`}
                  >
                    Use sourced values
                  </button>
                )}
              </div>
            </>
          )}
        </details>
        {undo && (
          <p className="ref-undo" role="status">
            Sourced values restored.{' '}
            <button
              type="button"
              className="ref-link"
              onClick={() => {
                refocus.current = true
                undo()
              }}
            >
              Undo
            </button>
          </p>
        )}
        <p className="ref-foot">
          {obtain && (
            <>
              <span className="ref-obtain" title="Where to get">
                {obtain.value}
                {tags('obtain')}
              </span>
              {' · '}
            </>
          )}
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
const chipLabel = (v: string) => (v === 'Machines' ? 'machines' : v)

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
      className={`chip ref-chip${n ? '' : ' is-empty'}`}
      style={cat ? ({ '--chip': CATEGORY_COLOR[cat], '--chip-ink': 'var(--ink)' } as CSSProperties) : undefined}
      aria-pressed={pressed}
      onClick={() => onChange(value)}
    >
      {text} <span className="ref-chip-n">{n}</span>
    </button>
  )
}

const hashFor = (q: string) => (q ? `#reference?q=${encodeURIComponent(q)}` : '#reference')

export default function Reference() {
  const [query, setQueryRaw] = useLocalStorage('reference:query', '')
  // '' (all), a Type name, or one machine category; older saves hold a single category and still work.
  const [filter, setFilterRaw] = useLocalStorage('reference:category', '')
  const [overrides, setOverrides] = useLocalStorage<Overrides>('reference:overrides', {})
  // One-step undo for "Use sourced values", shown in that card and dropped on the next action.
  const [undo, setUndo] = useState<{ id: string; prev: Overrides } | null>(null)
  const setQuery = (q: string) => {
    setUndo(null)
    setQueryRaw(q)
  }
  const setFilter = (f: string) => {
    setUndo(null)
    setFilterRaw(f)
  }

  // A deep link (#reference?q=...) beats whatever was stored, on mount and when the header search changes it later.
  // The chip resets only for a new query, so a reload of our own synced hash keeps it.
  const queryRef = useRef(query)
  useEffect(() => {
    queryRef.current = query
  }, [query])
  useEffect(() => {
    const apply = () => {
      const q = queryFromHash(window.location.hash)
      if (q === null || q === queryRef.current) return
      setQueryRaw(q)
      setFilterRaw('')
    }
    apply()
    window.addEventListener('hashchange', apply)
    return () => window.removeEventListener('hashchange', apply)
  }, [setQueryRaw, setFilterRaw])

  // Keep the address in step with the search, so a reload or a shared link shows the same thing.
  useEffect(() => {
    if (window.location.hash.split('?')[0] !== '#reference') return
    const want = hashFor(query.trim())
    if (window.location.hash !== want) history.replaceState(history.state, '', want)
  }, [query])

  const edited = useMemo(() => applyOverrides(ENTRIES, overrides), [overrides])
  const matching = useMemo(() => filterEntries(edited, query, ''), [edited, query])
  const shown = useMemo(() => filterEntries(matching, '', filter), [matching, filter])
  const count = (cats: readonly string[]) => matching.filter((e) => cats.includes(e.category)).length
  const searching = query.trim() !== ''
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
    setUndo({ id: entry.id, prev: overrides })
    setOverrides((o) => {
      const next = { ...o }
      for (const k of STAT_KEYS) delete next[overrideKey(entry.id, k)]
      return next
    })
  }
  const saveOverrides = (fn: (o: Overrides) => Overrides) => {
    setUndo(null)
    setOverrides(fn)
  }

  const clear = () => {
    setQuery('')
    setFilter('')
  }

  const card = (e: Entry) => (
    <Card
      key={e.id}
      entry={e}
      showCategory={searching}
      overrides={overrides}
      setOverrides={saveOverrides}
      onReset={reset}
      undo={
        undo?.id === e.id
          ? () => {
              setOverrides(() => undo.prev)
              setUndo(null)
            }
          : null
      }
    />
  )

  const guideText = `${guides.length} recipe${guides.length === 1 ? '' : 's'} and how-tos in Chemicals`

  return (
    <div className="ref">
      <h2 className="visually-hidden">Reference</h2>
      <p className="page-lead">Machines, items, vendors and salvage from community guides, every value with its source.</p>

      <section className="win ref-finder" aria-label="Search and filter">
        <div className="win-body">
          <input
            type="search"
            className="ref-search"
            aria-label="Search the reference"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Try PowerBloc, dream cap, 3 x 3"
          />
          <div className="ref-chips" role="group" aria-label="Category" ref={chipsRef}>
            <Chip value="" text="All" n={matching.length} pressed={!filter} onChange={setFilter} />
            <Chip
              value="Machines"
              text="All machines"
              n={count(TYPES.Machines)}
              pressed={filter === 'Machines'}
              onChange={setFilter}
            />
            {[...MACHINE_CATEGORIES, ...OTHER_CATS].map((c) => (
              <Chip key={c} value={c} text={c} n={count([c])} cat={c} pressed={chipValue === c} onChange={setFilter} />
            ))}
          </div>
          <p role="status" className="ref-count">
            {shown.length === 0 && guides.length > 0 ? (
              <>
                <b>{guideText}</b> · no catalogue entries
              </>
            ) : (
              <>
                <b>{shown.length}</b> {shown.length === ENTRIES.length ? 'entries' : `of ${ENTRIES.length} entries`}
                {guides.length > 0 && ` · ${guideText}`}
              </>
            )}
            {(query || filter) && (
              <>
                {' '}
                <button type="button" className="ref-link" onClick={clear}>
                  Clear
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

      {shown.length === 0 ? (
        guides.length === 0 && (
          <p className="ref-empty">
            Nothing {filter ? `in ${chipLabel(chipValue)} ` : ''}matches{searching ? ` “${query.trim()}”` : ''}.{' '}
            {filter && searching && (
              <>
                <button type="button" className="ref-link" onClick={() => setFilter('')}>
                  Search all
                </button>{' '}
                ·{' '}
              </>
            )}
            <button type="button" className="ref-link" onClick={clear}>
              Clear
            </button>{' '}
            · recipes live in <a href="#chemicals">Chemicals</a>.
          </p>
        )
      ) : searching ? (
        <ul className="ref-list ref-flat" aria-label="Matching entries">
          {shown.map(card)}
        </ul>
      ) : (
        groups.map(([c, es]) => (
          <section
            key={c}
            className="ref-group"
            style={colorStyle(CATEGORY_COLOR[c])}
            aria-labelledby={`ref-g-${CATEGORIES.indexOf(c)}`}
          >
            <h3 className="ref-group-h" id={`ref-g-${CATEGORIES.indexOf(c)}`}>
              <span className="ref-swatch" aria-hidden="true" />
              {c}
              <span className="ref-group-n">{es.length}</span>
            </h3>
            <ul className="ref-list">{es.map(card)}</ul>
          </section>
        ))
      )}

      <details className="disclosure">
        <summary>How this works / sources</summary>
        <p className="ref-muted">
          Collected from community guides. Footprints are inventory cells (width × height); power is kJ per night unless
          stated; prices are in Credits, as the guides give them. Machines you can place in the Machine Bay keep their Bay colour here. Values change between patches:
          anything marked unverified has sources that disagree. Open an entry's notes to see why, or correct a value for
          yourself (saved in this browser).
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
