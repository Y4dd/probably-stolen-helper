import { useMemo, useRef, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Entry, SourceKey, Stat, StatKey } from './data'
import { applyOverrides, filterEntries, overrideKey } from './search'
import type { Overrides } from './search'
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

export default function Reference() {
  const [query, setQuery] = useLocalStorage('reference:query', '')
  const [category, setCategory] = useLocalStorage('reference:category', '')
  const [overrides, setOverrides] = useLocalStorage<Overrides>('reference:overrides', {})
  // One-step undo for "Use sourced values", the only action here that throws data away.
  const [undo, setUndo] = useState<{ name: string; prev: Overrides } | null>(null)

  const shown = useMemo(
    () => filterEntries(applyOverrides(ENTRIES, overrides), query, category),
    [overrides, query, category],
  )

  const reset = (entry: Entry) => {
    setUndo({ name: entry.name, prev: overrides })
    setOverrides((o) => {
      const next = { ...o }
      for (const k of STAT_KEYS) delete next[overrideKey(entry.id, k)]
      return next
    })
  }

  const chips = ['', ...CATEGORIES]

  return (
    <>
      <input
        type="search"
        className="reference-search"
        aria-label="Search the reference"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search, e.g. water, PowerBloc, 3 x 3"
      />
      <div className="reference-chips" role="group" aria-label="Category">
        {chips.map((c) => (
          <button
            key={c || 'all'}
            type="button"
            className="reference-chip"
            aria-pressed={category === c}
            onClick={() => setCategory(c)}
          >
            {c || 'All'}
          </button>
        ))}
      </div>
      <p role="status" className="reference-muted reference-count">
        {shown.length === ENTRIES.length ? `${shown.length} entries` : `${shown.length} of ${ENTRIES.length} entries`}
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
      {shown.length === 0 ? (
        <p>
          Nothing matches.{' '}
          {(query || category) && (
            <button
              type="button"
              className="reference-link"
              onClick={() => {
                setQuery('')
                setCategory('')
              }}
            >
              Clear search
            </button>
          )}
        </p>
      ) : (
        <ul className="reference-list">
          {shown.map((e) => (
            <Card key={e.id} entry={e} overrides={overrides} setOverrides={setOverrides} onReset={reset} />
          ))}
        </ul>
      )}
      <details className="reference-about">
        <summary>About this data</summary>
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
