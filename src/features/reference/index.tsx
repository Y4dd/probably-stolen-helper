import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, KeyboardEvent } from 'react'
import { Icon } from '../../lib/Icon'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Entry, SourceKey, Stat, StatKey } from './data'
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
  typeOfFilter,
} from './search'
import type { Overrides, TypeName } from './search'
import './reference.css'

// The detail card says "Does" where the editor and the data say "Produces / does".
const PROP_LABELS: Record<StatKey, string> = { ...STAT_LABELS, output: 'Does' }

const colorStyle = (color: string) => ({ '--cat': color, '--swatch': color }) as CSSProperties
// "Bloxodes wiki: Machines (...)" reads as "Bloxodes wiki" on the card; the full title is the link's tooltip.
const sourceName = (k: SourceKey) => SOURCES[k].title.split(':')[0]
const sourcedValue = (id: string, k: StatKey) => ENTRIES.find((e) => e.id === id)?.stats[k]?.value

// The detail card sits beside the list from 960px (the shared .split breakpoint); below that it opens under its row.
const WIDE = '(min-width: 960px)'
const onWide = (cb: () => void) => {
  const m = window.matchMedia(WIDE)
  m.addEventListener('change', cb)
  return () => m.removeEventListener('change', cb)
}
const useWide = () => useSyncExternalStore(onWide, () => window.matchMedia(WIDE).matches)

// The table's columns, and the stats whose value opens with a figure worth setting bold.
const COLS = ['footprint', 'cost', 'power'] as const
type Col = (typeof COLS)[number]
const isCol = (k: StatKey): k is Col => (COLS as readonly string[]).includes(k)
const COL_HEADS: Record<Col, string> = { footprint: 'Footprint', cost: 'Cost', power: 'Power / night' }
const SORT_WORDS: Record<Col, [string, string]> = {
  footprint: ['smallest first', 'largest first'],
  cost: ['cheapest first', 'dearest first'],
  power: ['lowest first', 'highest first'],
}

/** A value's leading figure and the rest: "8 kJ per smelt" -> ["8 kJ", " per smelt"], "2 x 2 each" -> ["2 × 2", " each"]. */
function figure(k: StatKey, value: string): [string, string] | null {
  if (!isCol(k)) return null // "Does" and "Where to get" are sentences: a leading digit there is not a figure
  if (k !== 'footprint') return leadFigure(value)
  const m = /^(\d+)\s*x\s*(\d+)(.*)$/i.exec(value)
  return m ? [`${m[1]} × ${m[2]}`, m[3]] : null
}

/** What a column sorts by: cells for a footprint, Credits for a cost, kJ for power. null when the value has no such number. */
function sortNumber(k: Col, stat?: Stat): number | null {
  if (!stat) return null
  if (k === 'footprint') {
    const f = parseFootprint(stat.value, 99)
    return f && f.w * f.h
  }
  const lead = leadFigure(stat.value)?.[0]
  if (!lead?.includes(k === 'cost' ? 'Credits' : 'kJ')) return null
  return parseFloat(lead.replace(/,/g, '')) // "4-11 kJ" sorts by its low end
}

type Owned = { n: number; where: string[] }

/** What the player's storage holds, by item name. Read only: the hook would write a default back and change Inventory's first run. */
function readOwned(): Map<string, Owned> {
  const out = new Map<string, Owned>()
  try {
    const items: unknown = JSON.parse(localStorage.getItem('inventory:items') ?? '[]')
    if (!Array.isArray(items)) return out
    for (const it of items) {
      if (typeof it?.name !== 'string') continue
      const key = it.name.toLowerCase()
      const o = out.get(key) ?? { n: 0, where: [] }
      o.n += Number(it.quantity) || 0
      if (typeof it.location === 'string' && it.location && !o.where.includes(it.location)) o.where.push(it.location)
      out.set(key, o)
    }
  } catch {
    // unreadable storage: show nothing
  }
  return out
}

const CLOSED = '-' // the player shut the open card (lists under 960px only)

/**
 * Which entry shows its card. The player's pick if it is still listed, else the entry the search names
 * (the app search links here by name). Beside the list there is always one: the top hit.
 * Under its row a card opens by itself only when the search leaves a single hit.
 */
function pickEntry(shown: Entry[], sel: string, query: string, wide: boolean): Entry | null {
  if (sel === CLOSED && !wide) return null
  const q = query.trim().toLowerCase()
  return (
    shown.find((e) => e.id === sel) ??
    (q ? shown.find((e) => e.name.toLowerCase() === q) : undefined) ??
    (wide || (q && shown.length === 1) ? shown[0] : undefined) ??
    null
  )
}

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
  if (stat.unverified)
    return (
      <>
        {' '}
        <span className="sticker tone-unverified">unverified</span>
      </>
    )
  return null
}

// A tiny drawing of the footprint in inventory cells, like the Bay's part chips.
function Shape({ value, px }: { value: string; px: number }) {
  const fp = parseFootprint(value)
  if (!fp) return null
  return (
    <span
      className="ref-shape"
      style={{ width: fp.w * px + 1, height: fp.h * px + 1, '--px': `${px}px` } as CSSProperties}
      aria-hidden="true"
    />
  )
}

function Value({ k, stat }: { k: StatKey; stat: Stat }) {
  const f = figure(k, stat.value)
  if (!f) return <span className="ref-text">{stat.value}</span>
  return (
    <>
      <b className={`ref-fig${k === 'power' && f[0].includes('kJ') ? ' tone-ok' : ''}`}>{f[0]}</b>
      {f[1] && <span className="ref-rest">{f[1]}</span>}
    </>
  )
}

function Detail({
  entry,
  overrides,
  setOverrides,
  onReset,
  undo,
  have,
}: {
  entry: Entry
  have?: Owned
  overrides: Overrides
  setOverrides: (fn: (o: Overrides) => Overrides) => void
  onReset: (entry: Entry) => void
  undo: (() => void) | null
}) {
  const [draft, setDraft] = useState<Record<StatKey, string> | null>(null)
  const hasEdits = STAT_KEYS.some((k) => overrideKey(entry.id, k) in overrides)
  const notes = Object.values(entry.stats)
    .map((s) => s?.note ?? '')
    .join(' ')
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

  const listed = STAT_KEYS.filter((k) => entry.stats[k])
  const noted = listed.some((k) => entry.stats[k]!.note && !entry.stats[k]!.edited)

  return (
    <div className="ref-d">
      <p className="ref-desc">{entry.description}</p>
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
            <label key={k} className="field">
              <span>{STAT_LABELS[k]}</span>
              <input
                autoFocus={i === 0}
                value={draft[k]}
                onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
          <p className="fine">Leave a field blank to use the sourced value. Saved in this browser only.</p>
          <div className="ref-actions">
            <button type="submit">Save</button>
            <button type="button" onClick={close}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <>
          <dl className="ref-props">
            {have && (
              <div className="ref-prop">
                <dt>You have</dt>
                <dd>
                  <div className="ref-val">
                    <span>
                      <b className="ref-fig">{have.n}</b>
                      {have.where.length > 0 && <span className="ref-rest"> in {have.where.join(', ')}</span>}
                    </span>
                  </div>
                  <p className="fine">
                    From your <a href="#inventory">Inventory</a>.
                  </p>
                </dd>
              </div>
            )}
            {listed.map((k) => {
              const stat = entry.stats[k]!
              return (
                <div key={k} className="ref-prop">
                  <dt>{PROP_LABELS[k]}</dt>
                  <dd>
                    <div className={`ref-val ref-val-${k}`}>
                      {k === 'footprint' && <Shape value={stat.value} px={10} />}
                      <span>
                        <Value k={k} stat={stat} />
                        <Tags stat={stat} was={sourcedValue(entry.id, k)} />
                      </span>
                    </div>
                    {stat.note && !stat.edited && <p className="fine">{stat.note}</p>}
                  </dd>
                </div>
              )
            })}
            <div className="ref-prop">
              <dt>Sources</dt>
              <dd>
                <div className="ref-srcs">
                  {srcKeys.map((s) => (
                    <a key={s} href={SOURCES[s].url} target="_blank" rel="noreferrer" title={SOURCES[s].title}>
                      {sourceName(s)}
                    </a>
                  ))}
                </div>
                {!noted && <p className="fine">Sources agree on every value here.</p>}
              </dd>
            </div>
          </dl>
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
                className="quiet"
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
      {undo && (
        <p className="ref-undo fine" role="status">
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
    </div>
  )
}

// One table cell; the label is read out, since the rows are buttons, not table rows.
function Cell({ k, stat }: { k: StatKey; stat?: Stat }) {
  return (
    <span className={`ref-c ref-c-${k}`} title={stat?.value}>
      <span className="visually-hidden">{`${STAT_LABELS[k]}: ${stat ? '' : 'not listed'}`}</span>
      {stat ? (
        <>
          {k === 'footprint' && parseFootprint(stat.value) && (
            <span className="ref-shape-box">
              <Shape value={stat.value} px={4} />
            </span>
          )}
          <span className="ref-c-v">
            <Value k={k} stat={stat} />
          </span>
        </>
      ) : (
        <span className="ref-dash" aria-hidden="true">
          –
        </span>
      )}
    </span>
  )
}

const TYPE_OPTIONS: [TypeName | '', string][] = [
  ['', ''],
  ['Machines', 'Machines'],
  ['Items', 'Item'],
  ['Vendors', 'Vendor'],
  ['Salvage', 'Salvage'],
]

const hashFor = (q: string) => (q ? `#reference?q=${encodeURIComponent(q)}` : '#reference')

export default function Reference() {
  const [query, setQueryRaw] = useLocalStorage('reference:query', '')
  // '' (all), a Type name, or one category; older saves hold either and still work.
  const [filter, setFilterRaw] = useLocalStorage('reference:category', '')
  const [overrides, setOverrides] = useLocalStorage<Overrides>('reference:overrides', {})
  // One-step undo for "Use sourced values", shown in that card and dropped on the next action.
  const [undo, setUndo] = useState<{ id: string; prev: Overrides } | null>(null)
  const [sel, setSel] = useState('')
  // Sorting by a column drops the category groups: one flat list, entries without that number last.
  const [sort, setSort] = useState<{ k: Col; desc: boolean } | null>(null)
  const owned = useMemo(readOwned, [])
  const wide = useWide()
  const setQuery = (q: string) => {
    setUndo(null)
    setSel('')
    setQueryRaw(q)
  }
  const setFilter = (f: string) => {
    setUndo(null)
    setFilterRaw(f)
  }

  // A deep link (#reference?q=...) beats whatever was stored, on mount and when the app search changes it later.
  // The filter resets only for a new query, so a reload of our own synced hash keeps it.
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
      setSel('')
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
  const groups = CATEGORIES.map((c) => [c, shown.filter((e) => e.category === c)] as const).filter(
    ([, es]) => es.length,
  )
  const sorted = useMemo(() => {
    if (!sort) return null
    const num = (e: Entry) => sortNumber(sort.k, e.stats[sort.k])
    return [...shown].sort((a, b) => {
      const x = num(a)
      const y = num(b)
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1
      return sort.desc ? y - x : x - y
    })
  }, [shown, sort])
  // the card follows the order on screen
  const listed = sorted ?? groups.flatMap(([, es]) => es)
  const guides = useMemo(() => searchGuides(query), [query])
  const type = typeOfFilter(filter)
  const current = pickEntry(listed, sel, query, wide)

  // The sticky head's height, for rows scrolled into view beneath it.
  const rootRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const head = headRef.current!
    const ro = new ResizeObserver(() => rootRef.current?.style.setProperty('--ref-head', `${head.offsetHeight}px`))
    ro.observe(head)
    return () => ro.disconnect()
  }, [])

  // Keep the chosen row in view: after a search or a link here, and when another card closing moves it.
  const currentId = current?.id
  useEffect(() => {
    if (currentId) rootRef.current?.querySelector(`[data-id="${currentId}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [currentId, query, wide])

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

  // Up, Down, Home and End walk the rows; beside the list the card follows.
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    if (!(e.target as HTMLElement).matches('.ref-row')) return
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.ref-row')]
    const i = rows.indexOf(e.target as HTMLElement)
    const next = { ArrowDown: rows[i + 1], ArrowUp: rows[i - 1], Home: rows[0], End: rows[rows.length - 1] }[e.key]
    if (!next) {
      if (e.key === 'ArrowUp') searchRef.current?.focus() // off the top: back to the search field
      return
    }
    e.preventDefault()
    next.focus()
    if (wide) setSel(next.dataset.id!)
  }

  // key: the card holds a half-typed correction, which must never carry over to the next entry
  const detail = (e: Entry) => (
    <Detail
      key={e.id}
      entry={e}
      have={owned.get(e.name.toLowerCase())}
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

  const row = (e: Entry) => {
    const on = current?.id === e.id
    const stats = Object.values(e.stats)
    const have = owned.get(e.name.toLowerCase())
    // vendors and hand tools have no size, price or draw: the row says the first thing their card does instead
    const loneKey = COLS.some((k) => e.stats[k]) ? null : (['obtain', 'output'] as const).find((k) => e.stats[k])
    return (
      <li key={e.id} className={on && !wide ? 'is-open' : undefined} style={colorStyle(entryColor(e))}>
        <button
          type="button"
          className="ref-row"
          data-id={e.id}
          aria-current={wide && on ? 'true' : undefined}
          aria-expanded={wide ? undefined : on}
          onClick={() => {
            setUndo(null)
            setSel(on && !wide ? CLOSED : e.id)
          }}
        >
          <span className="ref-c ref-c-name">
            <span className="ref-name">
              <span className="swatch" aria-hidden="true" />
              {e.name}
            </span>
            {have && (
              <span className="ref-have" title={`You have ${have.n}`}>
                <span className="visually-hidden">you have </span>
                <Icon name="inventory" size={14} />
                {have.n}
              </span>
            )}
            {stats.some((s) => s?.edited) ? (
              <span className="sticker tone-info">your edit</span>
            ) : (
              stats.some((s) => s?.unverified) && <span className="sticker tone-unverified">unverified</span>
            )}
          </span>
          {loneKey ? (
            <span className="ref-c-figs">
              <span className="ref-c ref-c-lone" title={e.stats[loneKey]!.value}>
                <span className="visually-hidden">{`${PROP_LABELS[loneKey]}: `}</span>
                {e.stats[loneKey]!.value}
              </span>
            </span>
          ) : (
            <>
              <Cell k="footprint" stat={e.stats.footprint} />
              <span className="ref-c-figs">
                <Cell k="cost" stat={e.stats.cost} />
                <Cell k="power" stat={e.stats.power} />
              </span>
            </>
          )}
          {!wide && (
            <span className="ref-chev">
              <Icon name="chevron" size={16} />
            </span>
          )}
        </button>
        {on && !wide && <div className="ref-inline">{detail(e)}</div>}
      </li>
    )
  }

  const guideText = `${guides.length} recipe${guides.length === 1 ? '' : 's'} and how-tos in Chemicals`
  const filterName = type === 'Machines' && filter !== 'Machines' ? filter : type.toLowerCase()

  return (
    <div className="ref" ref={rootRef}>
      <h2 className="visually-hidden">Reference</h2>

      <div className={wide && current ? 'split ref-split' : undefined}>
        <section className={`win is-open ref-list${wide ? '' : ' is-inline'}`} aria-label="Entries">
          <div className="ref-head" ref={headRef}>
            <div className="win-title">
              <span>Entries</span>
              <span className="win-meta ref-count">
                <span role="status">
                  {shown.length === 0 && guides.length > 0 ? (
                    guideText
                  ) : (
                    <>
                      <b>{shown.length}</b>
                      {shown.length === ENTRIES.length ? 'in all' : `of ${ENTRIES.length}`}
                      {guides.length > 0 && <span className="ref-count-guides">{` · ${guideText}`}</span>}
                    </>
                  )}
                </span>
                {(query || filter) && (
                  <button type="button" className="ref-link" onClick={clear}>
                    Clear
                  </button>
                )}
              </span>
            </div>
            <div className="ref-finder">
              <div className="ref-finder-row">
                <label className="ref-search">
                  <Icon name="search" />
                  <input
                    type="search"
                    aria-label="Search the reference"
                    ref={searchRef}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      const first = rootRef.current?.querySelector<HTMLElement>('button.ref-row')
                      if (e.key !== 'ArrowDown' || !first) return
                      e.preventDefault()
                      first.focus()
                      if (wide) setSel(first.dataset.id!)
                    }}
                    placeholder="Try PowerBloc or 3 x 3"
                  />
                </label>
                <div className="seg ref-types" role="group" aria-label="Type">
                  {TYPE_OPTIONS.map(([t, value]) => {
                    const n = t ? count(TYPES[t]) : matching.length
                    return (
                      <button
                        key={t}
                        type="button"
                        className={n ? undefined : 'is-empty'}
                        aria-pressed={type === t}
                        title={`${n} ${n === 1 ? 'entry' : 'entries'}`}
                        onClick={() => setFilter(value)}
                      >
                        {t || 'All'}
                        <span className="ref-type-n" aria-hidden="true">
                          {n}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
              {type === 'Machines' && (
                <div className="ref-cats" role="group" aria-label="Machine category">
                  {MACHINE_CATEGORIES.map((c) => {
                    const n = count([c])
                    return (
                      <button
                        key={c}
                        type="button"
                        className={`chip${n ? '' : ' is-empty'}`}
                        style={{ '--chip': CATEGORY_COLOR[c], '--chip-ink': 'var(--ink)' } as CSSProperties}
                        aria-pressed={filter === c}
                        onClick={() => setFilter(filter === c ? 'Machines' : c)}
                      >
                        {c} <span className="ref-chip-n">{n}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="ref-row ref-cols" role="group" aria-label="Sort the list" hidden={shown.length === 0}>
              <span aria-hidden="true">Name</span>
              {COLS.map((k) => {
                const on = sort?.k === k
                return (
                  <button
                    key={k}
                    type="button"
                    className={`ref-sort${on ? (sort.desc ? ' is-desc' : ' is-asc') : ''}`}
                    aria-label={`Sort by ${STAT_LABELS[k].toLowerCase()}${on ? `, now ${SORT_WORDS[k][+sort.desc]}` : ''}`}
                    title={on && sort.desc ? 'Back to categories' : `Sort: ${SORT_WORDS[k][on ? 1 : 0]}`}
                    onClick={() => {
                      setSel('')
                      setSort(on ? (sort.desc ? null : { k, desc: true }) : { k, desc: false })
                    }}
                  >
                    {COL_HEADS[k]}
                    <Icon name="chevron" size={14} />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="win-body is-flush ref-body" onKeyDown={onKeys}>
            {guides.length > 0 && (
              <section aria-labelledby="ref-guides-h">
                <h3 className="ref-group-h" id="ref-guides-h">
                  <span className="label">Recipes and how-tos</span>
                  <span className="ref-group-n">on the Chemicals tab</span>
                </h3>
                <ul className="rows">
                  {guides.map((g) => (
                    <li key={g.id}>
                      <a className="row ref-guide" href={g.href}>
                        <span className="row-main">
                          <b>{g.title}</b>
                          <span className="fine">{g.summary}</span>
                        </span>
                        <span className="row-end">
                          <Icon name="arrow" size={16} />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {sorted && sort && sorted.length > 0 && (
              <section aria-labelledby="ref-sorted-h">
                <h3 className="ref-group-h" id="ref-sorted-h">
                  <span className="label">{`By ${STAT_LABELS[sort.k].toLowerCase()}, ${SORT_WORDS[sort.k][+sort.desc]}`}</span>
                  <button type="button" className="ref-link ref-unsort" onClick={() => setSort(null)}>
                    Back to categories
                  </button>
                </h3>
                <ul className="rows">{sorted.map(row)}</ul>
              </section>
            )}
            {!sorted &&
              groups.map(([c, es]) => (
                <section key={c} aria-labelledby={`ref-g-${CATEGORIES.indexOf(c)}`}>
                  <h3
                    className="ref-group-h"
                    id={`ref-g-${CATEGORIES.indexOf(c)}`}
                    style={colorStyle(CATEGORY_COLOR[c])}
                  >
                    <span className="swatch" aria-hidden="true" />
                    <span className="label">{c}</span>
                    <span className="ref-group-n">{es.length}</span>
                  </h3>
                  <ul className="rows">{es.map(row)}</ul>
                </section>
              ))}
            {shown.length === 0 && guides.length === 0 && (
              <div className="empty">
                <p>
                  Nothing {filter ? `in ${filterName} ` : ''}matches{searching ? ` “${query.trim()}”` : ''}.
                </p>
                <p className="muted">
                  Try a name, a size like 3 x 3, or a vendor. Recipes live in <a href="#chemicals">Chemicals</a>.
                </p>
                <div className="ref-actions">
                  {filter && searching && (
                    <button type="button" onClick={() => setFilter('')}>
                      Search all types
                    </button>
                  )}
                  <button type="button" onClick={clear}>
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        {wide && current && (
          <aside className="split-aside" aria-label="Selected entry">
            <section className="win ref-detail" style={colorStyle(entryColor(current))}>
              <div className="win-title">
                <span className="swatch" aria-hidden="true" />
                <h3>{current.name}</h3>
                <span className="win-meta">{current.category}</span>
              </div>
              <div className="win-body ref-detail-body">{detail(current)}</div>
              <p className="ref-keys fine" aria-hidden="true">
                <span className="kbd ref-key-up">
                  <Icon name="arrow" size={12} />
                </span>
                <span className="kbd ref-key-down">
                  <Icon name="arrow" size={12} />
                </span>
                move through the list
              </p>
            </section>
          </aside>
        )}
      </div>

      <details className="disclosure">
        <summary>How this works / sources</summary>
        <p className="ref-muted">
          Collected from community guides. Footprints are inventory cells (width × height); power is kJ per night unless
          stated; prices are in Credits, as the guides give them. Machines you can place in the Machine Bay keep their
          Bay colour here. Values change between patches: anything marked unverified has sources that disagree; the
          entry says why, and you can correct a value for yourself (saved in this browser). Up and Down move through the
          list.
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
