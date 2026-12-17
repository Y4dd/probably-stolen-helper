import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Entry, SourceKey, Stat, StatKey } from './data'
import {
  applyOverrides,
  filterEntries,
  MACHINE_CATEGORIES,
  overrideKey,
  queryFromHash,
  searchGuides,
  TYPES,
  typeOfFilter,
} from './search'
import type { Overrides, TypeName } from './search'
import './reference.css'

// Shown on the card itself; the rest sit behind the per-card details toggle.
const CARD_STATS: StatKey[] = ['footprint', 'power', 'cost']

function Tags({ stat }: { stat: Stat }) {
  if (stat.edited) return <span className="reference-tag"> (your edit)</span>
  if (stat.unverified) return <span className="reference-tag reference-warn"> (unverified)</span>
  return null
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

  const shownStats = CARD_STATS.filter((k) => entry.stats[k])

  return (
    <li className="reference-card">
      <div className="reference-card-head">
        <h3>{entry.name}</h3>
        <span className="reference-cat">{entry.category}</span>
      </div>
      <p className="reference-desc">{entry.description}</p>
      {shownStats.length > 0 && (
        <dl className="reference-stats">
          {shownStats.map((k) => (
            <div key={k}>
              <dt>{STAT_LABELS[k]}</dt>
              <dd>
                {entry.stats[k]!.value}
                <Tags stat={entry.stats[k]!} />
              </dd>
            </div>
          ))}
        </dl>
      )}
      <details className="reference-more">
        <summary>Details and sources</summary>
        {draft ? (
          <form
            className="reference-edit"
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
            <p className="reference-muted">Leave a field blank to use the sourced value. Saved in this browser only.</p>
            <div className="reference-actions">
              <button type="submit">Save</button>
              <button type="button" onClick={close}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <dl className="reference-all">
              {STAT_KEYS.filter((k) => entry.stats[k]).map((k) => {
                const s = entry.stats[k]!
                return (
                  <div key={k}>
                    <dt>{STAT_LABELS[k]}</dt>
                    <dd>
                      {s.value}
                      <Tags stat={s} />
                      {s.note && !s.edited && <small className="reference-note">{s.note}</small>}
                    </dd>
                  </div>
                )
              })}
            </dl>
            <p className="reference-srcs">
              Sources:{' '}
              {srcKeys.map((s, i) => (
                <span key={s}>
                  {i > 0 && ', '}
                  <a href={SOURCES[s].url} target="_blank" rel="noreferrer" title={SOURCES[s].title}>
                    {s}
                  </a>
                </span>
              ))}
            </p>
            <div className="reference-actions">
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
    </li>
  )
}

const TYPE_NAMES = Object.keys(TYPES) as TypeName[]

// A single-choice row of pressed buttons, the same pattern as before so keyboard and screen-reader use don't change.
function ChoiceRow({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: string; text: string }[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="reference-chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value || 'all'}
          type="button"
          className="reference-chip"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.text}
        </button>
      ))}
    </div>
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

  const type = typeOfFilter(filter)
  const shown = useMemo(
    () => filterEntries(applyOverrides(ENTRIES, overrides), query, filter),
    [overrides, query, filter],
  )
  const guides = useMemo(() => searchGuides(query), [query])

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
    <>
      <h2>Reference</h2>
      <p className="reference-intro">Machines, items, vendors and salvage from community guides, with sources.</p>
      <input
        type="search"
        className="reference-search"
        aria-label="Search the reference"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search, e.g. water, PowerBloc, dream cap"
      />
      <ChoiceRow
        label="Type"
        options={[{ value: '', text: 'All' }, ...TYPE_NAMES.map((t) => ({ value: t, text: t }))]}
        value={type}
        onChange={setFilter}
      />
      {type === 'Machines' && (
        <ChoiceRow
          label="Kind of machine"
          options={[{ value: 'Machines', text: 'All machines' }, ...MACHINE_CATEGORIES.map((c) => ({ value: c, text: c }))]}
          value={filter}
          onChange={setFilter}
        />
      )}
      <p role="status" className="reference-muted reference-count">
        {shown.length === ENTRIES.length ? `${shown.length} entries` : `${shown.length} of ${ENTRIES.length} entries`}
        {guides.length > 0 && ` · ${guides.length} in Chemicals`}
        {undo && (
          <>
            {' '}
            · Restored sourced values for {undo.name}.{' '}
            <button
              type="button"
              className="reference-link"
              onClick={() => {
                setOverrides(() => undo.prev)
                setUndo(null)
              }}
            >
              Undo
            </button>
          </>
        )}
      </p>
      {guides.length > 0 && (
        <section className="reference-guides" aria-labelledby="reference-guides-h">
          <h3 id="reference-guides-h">Recipes and how-tos</h3>
          <ul>
            {guides.map((g) => (
              <li key={g.id}>
                <a href={g.href}>{g.title}</a>
                <span className="reference-muted"> (Chemicals tab)</span>
                <p className="reference-desc">{g.summary}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
      {shown.length === 0 ? (
        guides.length === 0 && (
          <p>
            Nothing matches. Try <a href="#chemicals">Chemicals</a> for recipes.{' '}
            {(query || filter) && (
              <button type="button" className="reference-link" onClick={clear}>
                Clear search
              </button>
            )}
          </p>
        )
      ) : (
        <ul className="reference-list">
          {shown.map((e) => (
            <Card key={e.id} entry={e} overrides={overrides} setOverrides={setOverrides} onReset={reset} />
          ))}
        </ul>
      )}
      <details className="reference-about">
        <summary>How this works / sources</summary>
        <p className="reference-muted">
          Collected from community guides. Footprints are inventory cells (width x height); power is kJ per night unless
          stated. Values change between patches: anything marked unverified has sources that disagree. Open an entry to see
          its sources or correct a value for yourself (saved in this browser).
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
    </>
  )
}
