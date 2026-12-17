import { useMemo, useRef, useState } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CATEGORIES, ENTRIES, SOURCES, STAT_KEYS, STAT_LABELS } from './data'
import type { Entry, SourceKey, Stat, StatKey } from './data'
import { applyOverrides, filterEntries, overrideKey } from './search'
import type { Overrides } from './search'
import './reference.css'

function StatText({ stat }: { stat?: Stat }) {
  if (!stat) return <span className="reference-muted">-</span>
  return (
    <>
      {stat.value}
      {stat.edited && <span className="reference-tag"> (your edit)</span>}
      {stat.unverified && !stat.edited && <span className="reference-tag reference-warn"> (unverified)</span>}
      {stat.note && !stat.edited && <small className="reference-note">{stat.note}</small>}
    </>
  )
}

function Row({
  entry,
  overrides,
  setOverrides,
}: {
  entry: Entry
  overrides: Overrides
  setOverrides: (fn: (o: Overrides) => Overrides) => void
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

  const reset = () =>
    setOverrides((o) => {
      const next = { ...o }
      for (const k of STAT_KEYS) delete next[overrideKey(entry.id, k)]
      return next
    })

  return (
    <tr>
      <th scope="row">
        {entry.name}
        <small className="reference-note">{entry.description}</small>
      </th>
      <td>{entry.category}</td>
      {STAT_KEYS.map((k, i) => (
        <td key={k}>
          {draft ? (
            <input
              autoFocus={i === 0}
              className="reference-input"
              aria-label={`${STAT_LABELS[k]} for ${entry.name}`}
              value={draft[k]}
              onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') save()
                if (e.key === 'Escape') close()
              }}
            />
          ) : (
            <StatText stat={entry.stats[k]} />
          )}
        </td>
      ))}
      <td>
        {srcKeys.map((s) => (
          <a key={s} className="reference-src" href={SOURCES[s].url} target="_blank" rel="noreferrer" title={SOURCES[s].title}>
            {s}
          </a>
        ))}
      </td>
      <td className="reference-actions">
        {draft ? (
          <>
            <button type="button" onClick={save}>
              Save
            </button>
            <button type="button" onClick={close}>
              Cancel
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={startEdit}
            aria-label={`Edit ${entry.name}`}
            ref={(el) => {
              if (el && refocus.current) {
                refocus.current = false
                el.focus()
              }
            }}
          >
            Edit
          </button>
        )}
        {hasEdits && !draft && (
          <button type="button" onClick={reset} aria-label={`Reset ${entry.name} to sourced values`}>
            Reset
          </button>
        )}
      </td>
    </tr>
  )
}

export default function Reference() {
  const [query, setQuery] = useLocalStorage('reference:query', '')
  const [category, setCategory] = useLocalStorage('reference:category', '')
  const [overrides, setOverrides] = useLocalStorage<Overrides>('reference:overrides', {})

  const shown = useMemo(
    () => filterEntries(applyOverrides(ENTRIES, overrides), query, category),
    [overrides, query, category],
  )

  return (
    <>
      <h2>Reference</h2>
      <p className="reference-muted">
        Machines, vendors, salvage and items from community guides. Footprints are inventory cells (W x H); power is kJ per
        night unless stated. Values change between patches: anything marked unverified has conflicting sources. Use Edit to
        correct a value for yourself (saved in this browser).
      </p>
      <div className="reference-controls">
        <label>
          Search{' '}
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="e.g. water, 3 x 3" />
        </label>
        <label>
          Category{' '}
          <select value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All</option>
            {CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <span role="status" className="reference-muted">
          {shown.length} of {ENTRIES.length} entries
        </span>
      </div>
      <div className="reference-scroll">
        <table className="reference-table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Category</th>
              {STAT_KEYS.map((k) => (
                <th scope="col" key={k}>
                  {STAT_LABELS[k]}
                </th>
              ))}
              <th scope="col">Source</th>
              <th scope="col">
                <span className="reference-sr">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <Row key={e.id} entry={e} overrides={overrides} setOverrides={setOverrides} />
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 && <p>No entries match.</p>}
      <h3>Sources</h3>
      <ul>
        {Object.entries(SOURCES).map(([k, s]) => (
          <li key={k}>
            <strong>{k}</strong>: <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a>
          </li>
        ))}
      </ul>
    </>
  )
}
