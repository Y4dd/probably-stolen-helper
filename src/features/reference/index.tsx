import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { Icon } from '../../lib/Icon'
import { noBreak } from '../../lib/format'
import { useWide } from '../../lib/useWide'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { siteName } from '../../lib/sources'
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
const sourceName = (k: SourceKey) => siteName(SOURCES[k].url)
const sourcedValue = (id: string, k: StatKey) => ENTRIES.find((e) => e.id === id)?.stats[k]?.value


// The table's columns, and the stats whose value opens with a figure worth setting bold.
const COLS = ['footprint', 'cost', 'power'] as const
type Col = (typeof COLS)[number]
const isCol = (k: StatKey): k is Col => (COLS as readonly string[]).includes(k)
const COL_HEADS: Record<Col, string> = {
  footprint: 'Footprint',
  cost: 'Cost',
  power: 'Power / night',
}
const SORT_WORDS: Record<Col, [string, string]> = {
  footprint: ['smallest first', 'largest first'],
  cost: ['cheapest first', 'dearest first'],
  power: ['lowest first', 'highest first'],
}

/** A value's leading figure and the rest: "8 kJ per smelt" -> ["8 kJ", " per smelt"], "2 x 2 each" -> ["2 × 2", " each"]. */
function figure(k: StatKey, value: string): [string, string] | null {
  if (!isCol(k)) return null // "Does" and "Where to get" are sentences: a leading digit there is not a figure
  if (k === 'power') {
    const lead = leadFigure(value)
    return lead?.[0].includes('kJ') ? lead : null // "1.5 Credits per kJ used" is a sentence under Power, not a draw
  }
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

/**
 * What a table cell shows: the figure, plus "each" or (for power) the words right after the figure.
 * Bracketed notes and "base ..." stay in the card. Values that list several figures show how many or their range.
 * Power holds kJ only: a supply sentence ("Gives 2 kJ to each adjacent target") shows as "+2 kJ per target";
 * "None" and a price per kJ ("1.5 Credits per kJ used", which the Cost cell shows) are the one empty marker.
 */
type Shown = { fig: string; qual?: string } | { text: string } | { none: string }
/** A power value priced per kJ ("1.5 Credits per kJ used (less with ...)"): its first clause, in the source's words. */
const perUse = (value = '') => (/^[\d.,]+\s*Credits per kJ/.test(value) ? value.split(' (')[0] : null)
function cellShow(k: Col, value: string): Shown {
  if (value === 'None') return { none: 'None (sourced)' }
  if (k === 'power' && perUse(value)) return { none: 'No draw: paid per kJ used, see Cost' }
  const each = (rest: string) => (rest.trim() === 'each' ? 'each' : undefined)
  if (k === 'footprint') {
    const sizes = [...value.matchAll(/(\d+)\s*x\s*(\d+)/gi)]
    const m = /^(\d+)\s*x\s*(\d+)(.*)$/i.exec(value)
    if (m) return { fig: `${m[1]} × ${m[2]}`, qual: each(m[3]) }
    if (sizes.length > 1) return { fig: `${sizes.length} sizes` } // "Grid: small 9 x 7, medium 10 x 8, large 11 x 9"
    return { text: value }
  }
  const clause = value.split(/ \(|;/)[0]
  const gives = k === 'power' && /^(Gives|Charges)\b/.test(clause) ? /(\d+(?:\s*-\s*\d+)?)\s*kJ/.exec(clause) : null
  if (gives) {
    const per = /\bcells?\b/.test(clause) ? 'per cell' : /\btargets?\b/.test(clause) ? 'per target' : undefined
    return { fig: noBreak(`+${gives[1]} kJ`), qual: per }
  }
  const lead = leadFigure(value)
  if (lead && /kJ|Credits/.test(lead[0])) {
    const rest = lead[1].split(' (')[0].trim()
    return {
      fig: noBreak(lead[0]),
      qual: k === 'cost' ? each(rest) : rest || undefined,
    }
  }
  // "Value: 150 / 300 / 500 Credits", "I 350, II 400, III 600 Credits": low to high
  const nums = k === 'cost' && value.includes('Credits') ? (value.match(/\d+(?:,\d{3})*/g) ?? []) : []
  if (nums.length > 1) return { fig: `${nums[0]}–${nums[nums.length - 1]} Credits` }
  // a sentence: its first clause ("Gives 3 kJ per cell (6 kJ with ...)" -> "Gives 3 kJ per cell")
  return { text: noBreak(clause) }
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** The name with each searched word marked. */
function marked(text: string, query: string) {
  const ws = query.trim().split(/\s+/).filter(Boolean).map(escapeRe)
  if (!ws.length) return text
  return text
    .split(new RegExp(`(${ws.join('|')})`, 'gi'))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part))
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

// The card's 8 x 8 plate in miniature: a 24px patch of bay floor, 3px a cell, so every row's drawing takes the same box
// and a 4 x 7 still looks bigger than a 1 x 2. Empty (no floor) when the value is not one size, so the figures stay level.
function Shape({ value }: { value?: string }) {
  const fp = value ? parseFootprint(value, PLATE) : null
  return (
    <span className={`ref-mini${fp ? '' : ' is-blank'}`} aria-hidden="true">
      {fp && <span className="ref-shape" style={{ width: fp.w * 3 - 1, height: fp.h * 3 - 1 }} />}
    </span>
  )
}

/** A figure in text colour (never a state colour): the number bold, its unit quiet. "3 × 3" stays whole. */
function Fig({ text }: { text: string }) {
  const m = /^([+\d][\d,.\u2011–]*)[\s\u00a0]+([A-Za-z].*)$/.exec(text)
  return (
    <b className="ref-fig">
      {m ? (
        <>
          {m[1]}
          <span className="ref-unit">{`\u00a0${m[2]}`}</span>
        </>
      ) : (
        text
      )}
    </b>
  )
}

function Value({ k, stat }: { k: StatKey; stat: Stat }) {
  const f = figure(k, stat.value)
  if (!f) return <span className="ref-text">{noBreak(stat.value)}</span>
  return (
    <>
      <Fig text={noBreak(f[0])} />
      {f[1] && <span className="ref-rest">{f[1]}</span>}
    </>
  )
}

// The footprint drawn on a patch of bay floor, one square per inventory cell, at the same scale for every entry,
// so a 4 x 7 looks twice the size of a 3 x 3. It stays mounted while the card changes, so the part resizes in place.
const PLATE = 8 // cells across and down
function Plate({ w, h }: { w: number; h: number }) {
  const style = {
    '--w': w,
    '--h': h,
    '--x': Math.floor((PLATE - w) / 2),
    '--y': Math.floor((PLATE - h) / 2),
  }
  return (
    <div className="ref-plate" aria-hidden="true">
      <span className="ref-part" style={style as CSSProperties} />
    </div>
  )
}

const SAME_MAX = 8 // names under "Also 3 × 3" before "Show all"

// A footprint as the search writes it ("2 x 2 each" -> "2 x 2"), or null.
const sizeOf = (e: Entry) => {
  const m = /^(\d+)\s*x\s*(\d+)/i.exec(e.stats.footprint?.value ?? '')
  return m && `${m[1]} x ${m[2]}`
}

// "Where to get" names vendors that have their own entry: each name opens that entry.
const VENDORS = ENTRIES.filter((e) => e.category === 'Vendor')
const VENDOR_RE = new RegExp(`(${VENDORS.map((v) => escapeRe(v.name)).join('|')})`)
function Linked({ text, self, onPick }: { text: string; self: string; onPick: (id: string) => void }) {
  return text.split(VENDOR_RE).map((part, i) => {
    const v = i % 2 ? VENDORS.find((e) => e.name === part && e.id !== self) : undefined
    return v ? (
      <button key={i} type="button" className="link" onClick={() => onPick(v.id)}>
        {part}
      </button>
    ) : (
      part
    )
  })
}

function Detail({
  entry,
  overrides,
  setOverrides,
  onReset,
  onPick,
  sameSize,
  undo,
  have,
  frame,
}: {
  entry: Entry
  onPick: (id: string) => void
  /** the other entries with this footprint */
  sameSize: Entry[]
  have?: Owned
  overrides: Overrides
  setOverrides: (fn: (o: Overrides) => Overrides) => void
  onReset: (entry: Entry) => void
  undo: (() => void) | null
  /** lays out the card's body and its foot (actions, undo); beside the list the foot sits outside the scrolling body */
  frame?: (body: ReactNode, foot: ReactNode) => ReactNode
}) {
  // A half-typed correction belongs to its entry: moving to another entry drops it.
  const [editing, setEditing] = useState<{
    id: string
    v: Record<StatKey, string>
  } | null>(null)
  if (editing && editing.id !== entry.id) setEditing(null)
  const draft = editing?.id === entry.id ? editing.v : null
  const setDraft = (v: Record<StatKey, string> | null) => setEditing(v && { id: entry.id, v })
  // "Also 3 × 3" lists a few names, then "Show all"; opened for one entry at a time
  const [moreFor, setMoreFor] = useState<string | null>(null)
  const allSame = moreFor === entry.id
  const focusMore = useRef(false)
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
  // Return focus to "Correct a value" after the editor closes or an undo, so keyboard users keep their place.
  const refocus = useRef(false)
  const focusUndo = useRef(false) // set by "Use sourced values" only, so a re-render never pulls focus into the card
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

  // Size, price and draw are the figures people look up: they lead, big, beside the drawing.
  const figs = COLS.filter((k) => entry.stats[k])
  const words = (['output', 'obtain'] as const).filter((k) => entry.stats[k])
  const noted = STAT_KEYS.filter((k) => entry.stats[k]?.note && !entry.stats[k]!.edited)
  const drawn = entry.stats.footprint && parseFootprint(entry.stats.footprint.value, PLATE)

  // the state rides on the label line, so the figure under it stays one clean line
  const fig = (k: StatKey) => {
    const stat = entry.stats[k]!
    const was = sourcedValue(entry.id, k)
    return (
      <div key={k} className="ref-spec-fig">
        <dt>
          <span className="label">{PROP_LABELS[k]}</span>
          {stat.edited ? (
            <span className="sticker tone-info" title={was ? `Sourced value: ${was}` : 'No sourced value'}>
              your edit
            </span>
          ) : (
            stat.unverified && <span className="sticker tone-unverified">unverified</span>
          )}
        </dt>
        <dd>
          <Value k={k} stat={stat} />
          {stat.edited && was && (
            <s className="ref-was">
              <span className="visually-hidden">sourced value </span>
              {was}
            </s>
          )}
        </dd>
      </div>
    )
  }

  const actions = !draft && (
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
            focusUndo.current = true
            onReset(entry)
          }}
          aria-label={`Undo my edits to ${entry.name}`}
        >
          Use sourced values
        </button>
      )}
    </div>
  )
  const undoLine = (
    <p className="undo-line" role="status">
      {undo && (
        <>
          Sourced values restored.
          <button
            type="button"
            className="link"
            ref={(el) => {
              if (el && focusUndo.current) {
                focusUndo.current = false
                el.focus()
              }
            }}
            onClick={() => {
              refocus.current = true
              undo()
            }}
          >
            Undo
          </button>
        </>
      )}
    </p>
  )
  const foot = (
    <>
      {actions}
      {undoLine}
    </>
  )
  const body = (
    <>
      {(figs.length > 0 || have) && !draft && (
        <div className={`ref-spec${drawn ? '' : ' is-flat'}`}>
          {drawn && <Plate w={drawn.w} h={drawn.h} />}
          <dl className="ref-spec-figs">
            {figs.map(fig)}
            {have && (
              <div className="ref-spec-fig">
                <dt className="label">You have</dt>
                <dd>
                  <b className="ref-fig">{have.n}</b>
                  {have.where.length > 0 && <span className="ref-rest">{` in ${have.where.join(', ')}`}</span>}
                  <a className="ref-have-link" href="#inventory">
                    See Inventory
                  </a>
                </dd>
              </div>
            )}
          </dl>
        </div>
      )}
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
          {noted.length > 0 && (
            <div
              className={`callout ref-notes ${noted.some((k) => entry.stats[k]!.unverified) ? 'tone-unverified' : 'tone-info'}`}
            >
              <p className="label">Where sources differ</p>
              {noted.map((k) => (
                <p key={k}>
                  <b>{PROP_LABELS[k]}:</b> {entry.stats[k]!.note}
                </p>
              ))}
            </div>
          )}
          <dl className="ref-props">
            {words.map((k) => (
              <div key={k} className="ref-prop">
                <dt>{PROP_LABELS[k]}</dt>
                <dd>
                  <span>
                    {k === 'obtain' ? (
                      <Linked text={entry.stats[k]!.value} self={entry.id} onPick={onPick} />
                    ) : (
                      entry.stats[k]!.value
                    )}
                    <Tags stat={entry.stats[k]!} was={sourcedValue(entry.id, k)} />
                  </span>
                </dd>
              </div>
            ))}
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
                {noted.length === 0 && <p className="fine">Sources agree on every value here.</p>}
              </dd>
            </div>
            {sameSize.length > 0 && (
              <div className="ref-prop">
                <dt>{`Also ${noBreak(sizeOf(entry)!.replace(' x ', ' × '))}`}</dt>
                <dd>
                  <span className="ref-same">
                    {(allSame ? sameSize : sameSize.slice(0, SAME_MAX)).map((x, i) => (
                      <button
                        key={x.id}
                        type="button"
                        className="link"
                        onClick={() => onPick(x.id)}
                        ref={(el) => {
                          if (el && i === SAME_MAX && focusMore.current) {
                            focusMore.current = false
                            el.focus()
                          }
                        }}
                      >
                        {x.name}
                      </button>
                    ))}
                    {!allSame && sameSize.length > SAME_MAX && (
                      <button
                        type="button"
                        className="link ref-same-more"
                        onClick={() => {
                          focusMore.current = true // the first name it adds takes focus, since this button goes
                          setMoreFor(entry.id)
                        }}
                      >
                        {`Show all ${sameSize.length}`}
                      </button>
                    )}
                  </span>
                </dd>
              </div>
            )}
          </dl>
        </>
      )}
    </>
  )
  return frame ? (
    frame(body, foot)
  ) : (
    <div className="ref-d">
      {body}
      {foot}
    </div>
  )
}

// A row's state as a dot after its name; the title bar's legend names it, the card says it in full.
const MARKS = {
  edit: { tone: 'tone-info', word: 'your edit' },
  unverified: { tone: 'tone-unverified', word: 'unverified' },
} as const
type Mark = keyof typeof MARKS
const mark = (e: Entry): Mark | null => {
  const stats = Object.values(e.stats)
  return stats.some((s) => s?.edited) ? 'edit' : stats.some((s) => s?.unverified) ? 'unverified' : null
}
function Dot({ tone, word }: { tone: string; word: string }) {
  return (
    <span className={`sticker is-dot ${tone}`} title={word[0].toUpperCase() + word.slice(1)}>
      <span className="visually-hidden">{word}</span>
    </span>
  )
}

// One table cell; the label is read out, since the rows are buttons, not table rows.
// `per` is a price per kJ used, from the power value: the Cost cell carries it as a second line.
function Cell({ k, stat, per }: { k: Col; stat?: Stat; per?: string | null }) {
  const show = stat && cellShow(k, stat.value)
  // one empty marker: "—", its title saying whether the guides say none or nobody knows
  const none = !show ? 'Not known' : 'none' in show ? (stat.unverified ? 'None (unverified)' : show.none) : null
  return (
    <span className={`ref-c ref-c-${k}`} title={none ?? stat?.value}>
      {k === 'footprint' && <Shape value={stat?.value} />}
      {none || !show || 'none' in show ? (
        <span className="ref-dash">
          <span aria-hidden="true">—</span>
          <span className="visually-hidden">{`${STAT_LABELS[k]}: ${none![0].toLowerCase()}${none!.slice(1)}`}</span>
        </span>
      ) : (
        <span className="ref-c-stack">
          <span className="visually-hidden">{`${STAT_LABELS[k]}: `}</span>
          {'text' in show ? (
            <span className="ref-text">{show.text}</span>
          ) : (
            // the words after a figure show whole or not at all: they drop to a hidden second line when short of room
            <span className="ref-c-v">
              <Fig text={show.fig} />
              {show.qual && <span className="ref-rest">{show.qual}</span>}
            </span>
          )}
          {per && <span className="fine ref-per">{per}</span>}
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
  const ownedOf = (e: Entry) => owned.get(e.name.toLowerCase())
  // "In my inventory": only what the player's storage holds. Off, and hidden, until a save or Inventory lists something.
  const [mine, setMineRaw] = useState(false)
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
      setMineRaw(false)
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
  const found = useMemo(() => filterEntries(edited, query, ''), [edited, query])
  // the owned filter sits upstream of the type counts, so every count says what a press would show
  const matching = useMemo(
    () => (mine ? found.filter((e) => owned.has(e.name.toLowerCase())) : found),
    [found, mine, owned],
  )
  const shown = useMemo(() => filterEntries(matching, '', filter), [matching, filter])
  const ownedN = filterEntries(found, '', filter).filter((e) => owned.has(e.name.toLowerCase())).length
  const setMine = (on: boolean) => {
    setUndo(null)
    setSel('')
    setMineRaw(on)
  }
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
  // the legend names only the marks the list shows
  const legend = (Object.keys(MARKS) as Mark[]).filter((k) => shown.some((e) => mark(e) === k))

  // The sticky head's height, for rows scrolled into view beneath it.
  const rootRef = useRef<HTMLDivElement>(null)
  const headRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const head = headRef.current!
    const set = () => rootRef.current?.style.setProperty('--ref-head', `${head.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(head)
    return () => ro.disconnect()
  }, [])

  // Keep the chosen row in view: after a search or a link here, and when another card closing moves it.
  const currentId = current?.id
  const cardBodyRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    cardBodyRef.current?.scrollTo(0, 0)
  }, [currentId]) // a new entry's card starts at its top
  const focusPick = useRef(false) // set by a link in the card: its row takes focus once it is the open entry
  useEffect(() => {
    const el = currentId && rootRef.current?.querySelector<HTMLElement>(`[data-id="${currentId}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'nearest' })
    if (focusPick.current) el.focus({ preventScroll: true })
    focusPick.current = false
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
    setMineRaw(false)
  }

  // Open another entry from a card (a vendor named under "Where to get"), widening the list if it hides that entry,
  // then put focus on its row: the link that was pressed may not exist in the new card.
  const pick = (id: string) => {
    if (!listed.some((e) => e.id === id)) clear()
    setUndo(null)
    setSel(id)
    focusPick.current = true
  }

  // Up, Down, Home and End walk the rows; beside the list the card follows.
  const onKeys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    if (!(e.target as HTMLElement).matches('.ref-row')) return
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('.ref-row')]
    const i = rows.indexOf(e.target as HTMLElement)
    const next = {
      ArrowDown: rows[i + 1],
      ArrowUp: rows[i - 1],
      Home: rows[0],
      End: rows[rows.length - 1],
    }[e.key]
    if (!next) {
      if (e.key === 'ArrowUp') searchRef.current?.focus() // off the top: back to the search field
      return
    }
    e.preventDefault()
    next.focus()
    if (wide) setSel(next.dataset.id!)
  }

  // not keyed: the card beside the list stays mounted, so its drawing resizes from one entry to the next
  const detail = (e: Entry, frame?: (body: ReactNode, foot: ReactNode) => ReactNode) => (
    <Detail
      frame={frame}
      entry={e}
      sameSize={sizeOf(e) ? edited.filter((x) => x.id !== e.id && sizeOf(x) === sizeOf(e)) : []}
      have={ownedOf(e)}
      overrides={overrides}
      setOverrides={saveOverrides}
      onReset={reset}
      onPick={pick}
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
    const m = mark(e)
    const have = ownedOf(e)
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
              {marked(e.name, query)}
              {m && (
                <>
                  {'\u00a0'}
                  <Dot {...MARKS[m]} />
                </>
              )}
            </span>
            {have && (
              <span className="ref-have" title={`${have.n} in your inventory`}>
                <Icon name="inventory" size={14} />
                <span aria-hidden="true">{have.n}</span>
                <span className="visually-hidden">{`${have.n} in your inventory`}</span>
              </span>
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
                <Cell k="cost" stat={e.stats.cost} per={perUse(e.stats.power?.value)} />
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
  const hasOwned = owned.size > 0
  const narrowed = Boolean(query || filter || mine)

  // "In my inventory": in the Name column head beside the table, in the find row where the heads are hidden (800px and under)
  const ownChip = (where: 'head' | 'find') =>
    hasOwned && (
      <button
        type="button"
        className={`chip ref-own is-${where}`}
        aria-pressed={mine}
        aria-label={`In my inventory, ${ownedN} ${ownedN === 1 ? 'entry' : 'entries'}`}
        title={mine ? 'Show everything again' : 'Only what your inventory holds'}
        onClick={() => setMine(!mine)}
      >
        <Icon name="inventory" size={14} />
        {where === 'head' && <span className="ref-own-words">In my inventory</span>}
        <span className="ref-chip-n">{ownedN}</span>
      </button>
    )

  const nothing = mine && !searching ? 'Nothing here is in your inventory' : `Nothing ${mine ? 'in your inventory ' : ''}${filter ? `in ${filterName} ` : ''}matches${searching ? ` “${query.trim()}”` : ''}`

  return (
    <div className="ref" ref={rootRef}>
      <h2 className="visually-hidden">Reference</h2>

      <div className={wide && current ? 'split ref-split' : undefined}>
        <div className="ref-main">
          <section className={`win ref-list${wide ? '' : ' is-inline'}`} aria-label="Entries">
            <div className="win-title">
              <span>Entries</span>
              <span className="win-meta ref-meta">
                {(legend.length > 0 || hasOwned) && (
                  <span className="ref-legend" aria-hidden="true">
                    {legend.map((k) => (
                      <span key={k}>
                        <span className={`sticker is-dot ${MARKS[k].tone}`} />
                        {MARKS[k].word}
                      </span>
                    ))}
                    {hasOwned && (
                      <span className="ref-legend-own">
                        <Icon name="inventory" size={14} />
                        in your inventory
                      </span>
                    )}
                  </span>
                )}
                <span className="visually-hidden" role="status">
                  {shown.length === 0 && guides.length > 0
                    ? guideText
                    : `${shown.length} of ${ENTRIES.length} entries${guides.length ? `, ${guideText}` : ''}`}
                </span>
                {narrowed && (shown.length > 0 || guides.length > 0) && ( // with nothing listed, the empty state has its own
                  <button type="button" className="link" onClick={clear}>
                    Show all
                  </button>
                )}
              </span>
            </div>

            <div className="win-sticky ref-head" ref={headRef}>
              <div className="ref-finder">
                <div className="ref-finder-row">
                  <label className="find ref-find">
                    <Icon name="search" />
                    <input
                      type="search"
                      aria-label="Search the reference"
                      ref={searchRef}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => {
                        // Down walks into the list; Enter also opens the top hit
                        const first = rootRef.current?.querySelector<HTMLElement>('button.ref-row')
                        if (!first || (e.key !== 'ArrowDown' && e.key !== 'Enter')) return
                        e.preventDefault()
                        first.focus()
                        if (wide || e.key === 'Enter') setSel(first.dataset.id!)
                      }}
                      placeholder="PowerBloc, 3 x 3"
                    />
                    <button
                      type="button"
                      className="icon quiet"
                      aria-label="Clear the search"
                      onClick={() => {
                        setQuery('')
                        searchRef.current?.focus()
                      }}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  </label>
                  {ownChip('find')}
                  <div className="seg ref-types" role="group" aria-label="Type">
                    {TYPE_OPTIONS.map(([t, value]) => {
                      const n = t ? count(TYPES[t]) : matching.length
                      return (
                        <button
                          key={t}
                          type="button"
                          className={n ? undefined : 'is-empty'}
                          aria-pressed={type === t}
                          aria-label={`${t || 'All'}, ${n} ${n === 1 ? 'entry' : 'entries'}`}
                          onClick={() => setFilter(value)}
                        >
                          <span>{t || 'All'}</span>
                          <span className="ref-type-n">{n}</span>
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
                          style={
                            {
                              '--chip': CATEGORY_COLOR[c],
                              '--chip-ink': 'var(--ink)',
                            } as CSSProperties
                          }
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
              <div className="ref-row ref-cols" role="group" aria-label="Sort the list" hidden={shown.length === 0 && !mine}>
                <span className="ref-cols-name">
                  <span aria-hidden="true">Name</span>
                  {ownChip('head')}
                </span>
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
                          <Icon name="arrow" size={16} className="row-go" />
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
                    <button type="button" className="link ref-unsort" onClick={() => setSort(null)}>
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
                  <p>{nothing}.</p>
                  <p className="muted">
                    {mine
                      ? 'Only entries named like an item in your inventory show while this is on.'
                      : (
                      <>
                        Try a name, a size like 3 x 3, or a vendor. Recipes live in <a href="#chemicals">Chemicals</a>.
                      </>
                    )}
                  </p>
                  <div className="empty-actions">
                    {mine && (
                      <button type="button" onClick={() => setMine(false)}>
                        Show what I don’t own too
                      </button>
                    )}
                    {!mine && filter && searching && (
                      <button type="button" onClick={() => setFilter('')}>
                        Search all types
                      </button>
                    )}
                    <button type="button" onClick={clear}>
                      Show all
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>

          <details className="disclosure ref-about">
            <summary>How this works / sources</summary>
            <p className="muted">
              Collected from community guides. Footprints are inventory cells (width × height), drawn on a patch of bay
              floor at one scale; power is kJ per night unless stated; prices are in Credits, as the guides give them. A
              figure with + is what a power source gives each neighbour. “—” means the guides list none (or nobody knows
              yet: point at it to see which). Machines you can place in the Machine Bay keep their Bay colour on their
              card. Values change between patches: anything marked unverified has sources that disagree; the entry says
              why, and you can correct a value for yourself (saved in this browser). Up and Down move through the list.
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

        {wide && current && (
          <aside className="split-aside" aria-label="Selected entry">
            <section className="win ref-detail" style={colorStyle(entryColor(current))}>
              <div className="win-title">
                <span className="swatch" aria-hidden="true" />
                <h3>{current.name}</h3>
                <span className="win-meta">{current.category}</span>
              </div>
              {detail(current, (body, foot) => (
                <>
                  <div className="win-body scroll-pane ref-detail-body" ref={cardBodyRef}>
                    <div className="ref-d">{body}</div>
                  </div>
                  <div className="ref-foot">
                    {foot}
                    <p className="ref-keys fine">
                      <span className="kbd ref-key-up">
                        <Icon name="arrow" size={12} />
                        <span className="visually-hidden">Up</span>
                      </span>
                      <span className="visually-hidden"> and </span>
                      <span className="kbd ref-key-down">
                        <Icon name="arrow" size={12} />
                        <span className="visually-hidden">Down</span>
                      </span>
                      move through the list
                    </p>
                  </div>
                </>
              ))}
            </section>
          </aside>
        )}
      </div>
    </div>
  )
}
