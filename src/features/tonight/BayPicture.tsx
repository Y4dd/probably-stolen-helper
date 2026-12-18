// The player's Machine Bay as a small, read-only picture beside the night's verdict. Every figure comes from the
// Bay's own functions (scoreBay, fedKj, results); nothing is worked out here.
import { useState, type CSSProperties } from 'react'
import { dims, fedKj, isExample, normalizeStore, shapeCells, STORE_KEY, type Bay } from '../bay/model'
import { partColor } from '../bay/parts'
import { results } from '../bay/results'
import { Icon } from '../../lib/Icon'

/** The active bay from storage; null when none is stored or it can't be read (same rule as summary.ts). */
function readBay(get: (key: string) => string | null): Bay | null {
  try {
    const raw = get(STORE_KEY)
    if (raw === null) return null
    const store = normalizeStore(JSON.parse(raw), () => ({ bays: [], active: 0 }))
    return store.bays[store.active] ?? null
  } catch {
    return null
  }
}

const count = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

const vars = (v: Record<string, string | number>) => v as CSSProperties

// Drawn like the Bay's own grid (floor, gridlines, a block per part in its hue), sized by the column it sits in.
// Fill = which part it is; green edge = charged by a PowerBloc (the Bay's rule); faded = never takes a charge.
// hint = a part pointed at from the list under the picture: it keeps its light and the rest step back.
function Picture({ bay, charged, hint }: { bay: Bay; charged: Set<string>; hint: string | null }) {
  return (
    <span className="tonight-floor" aria-hidden="true">
      <span className={`tonight-board${bay.w <= 16 ? ' has-names' : ''}${hint ? ' has-hint' : ''}`} style={vars({ '--cols': bay.w, '--rows': bay.h })}>
        {bay.items.map((it) => {
          const d = dims(it)
          const state = (it.kind === 'bloc' ? 'is-bloc' : it.kind === 'other' ? 'is-other' : charged.has(it.uid) ? 'is-lit' : 'is-unlit') + (it.uid === hint ? ' is-hint' : '')
          const box = vars({ '--x': it.x, '--y': it.y, '--w': d.w, '--h': d.h, '--part': partColor(it.catalogId) })
          // masked (non-rectangular) parts are drawn cell by cell; the rest as one block
          return it.cells ? (
            <span key={it.uid} className={`tonight-part is-masked ${state}`} style={box}>
              {shapeCells(it).map(([x, y]) => <span key={`${x},${y}`} style={vars({ '--x': x, '--y': y })} />)}
            </span>
          ) : (
            <span key={it.uid} className={`tonight-part ${state}`} style={box}>
              {d.w * d.h >= 6 && Math.min(d.w, d.h) >= 2 && <span className="tonight-part-name">{it.name}</span>}
            </span>
          )
        })}
      </span>
    </span>
  )
}

/** draw = Energy's total kJ draw, shown only when the bay's own parts carry no power need to compare against. */
export default function BayPicture({ get, draw }: { get: (key: string) => string | null; draw: number | null }) {
  const bay = readBay(get)
  const [hint, setHint] = useState<string | null>(null)

  if (!bay) {
    return (
      <section className="win" aria-labelledby="tonight-bay">
        <h3 className="win-title" id="tonight-bay">Machine Bay</h3>
        <div className="win-body">
          <div className="empty is-dashed">
            <p>Not laid out yet</p>
            <p className="fine">Place your machines and PowerBlocs to see the kJ they get each night.</p>
            <a className="tonight-step" href="#bay">Lay out your bay <Icon name="arrow" size={16} /></a>
          </div>
        </div>
      </section>
    )
  }

  const res = results(bay)
  const example = isExample(bay)
  const f = fedKj(bay.items)
  const short = f.need - f.fed
  // machines that get less than they draw, biggest gap first: the "+2 kJ of 6" the Bay's results list shows
  const got = new Map(res.charged.map((r) => [r.item.uid, r.kj]))
  const hungry = bay.items
    .flatMap((it) => (it.need && (got.get(it.uid) ?? 0) < it.need ? [{ uid: it.uid, name: it.name, kj: got.get(it.uid) ?? 0, need: it.need }] : []))
    .sort((a, b) => b.need - b.kj - (a.need - a.kj))
  const never = bay.items.filter((it) => it.kind === 'other').length
  const tone = f.need > 0 ? (short > 0 ? 'warn' : 'ok') : draw !== null ? (res.kj >= draw ? 'ok' : 'warn') : null
  return (
    <section className="win tonight-bay" aria-labelledby="tonight-bay">
      <div className="win-title">
        <h3 id="tonight-bay">Machine Bay</h3>
        <span className="win-meta" style={res.kj > 0 ? undefined : vars({ '--tone': 'var(--muted)' })}><b>{res.kj.toLocaleString()}</b> kJ a night</span>
      </div>
      <div className="win-body is-flush">
        <a className="tonight-bay-link" href="#bay">
          <Picture bay={bay} charged={new Set(res.charged.map((r) => r.item.uid))} hint={hint} />
          <span className="tonight-bay-cap">
            <span className="tonight-bay-name">{example ? 'Example bay' : bay.name}</span>
            <span className="tonight-step">{example ? 'Lay out your own' : 'Open the bay'} <Icon name="arrow" size={16} /></span>
          </span>
        </a>
        <div className="tonight-bay-info">
          {example && <p><span className="sticker tone-info">Example</span> Not your bay yet: this is the built-in example layout.</p>}
          {!example && f.need > 0 && (
            <>
              <p>
                <span className={`sticker tone-${tone}`}>{short > 0 ? `Short ${short} kJ` : 'All fed'}</span>{' '}
                Machines get <b>{f.fed}</b> of the {f.need} kJ they draw a night.
              </p>
              <div className={`meter tone-${tone}`} style={vars({ '--value': `${Math.min(100, (f.fed / f.need) * 100)}%` })} aria-hidden="true"><span /></div>
              {hungry.length > 0 && (
                <ul className="tonight-hungry" aria-label="Machines that get less than they draw">
                  {hungry.slice(0, 3).map((m) => <li key={m.uid} data-part onPointerEnter={() => setHint(m.uid)} onPointerLeave={() => setHint(null)}><span>{m.name}</span><span><b>{m.kj}</b> of {m.need} kJ</span></li>)}
                  {hungry.length > 3 && <li><span className="muted">and {hungry.length - 3} more</span></li>}
                </ul>
              )}
            </>
          )}
          {!example && f.need === 0 && draw !== null && (
            <>
              <p>
                <span className={`sticker tone-${tone}`}>{res.kj >= draw ? 'Covered' : 'Short'}</span>{' '}
                {res.kj >= draw ? 'Covers' : 'Short of'} your machines' <b>{draw.toLocaleString()} kJ</b> draw.
              </p>
              <div className={`meter tone-${tone}`} style={vars({ '--value': `${draw > 0 ? Math.min(100, (res.kj / draw) * 100) : 100}%` })} aria-hidden="true"><span /></div>
            </>
          )}
          <ul className="tonight-key fine" aria-label="Key">
            <li><span className="tonight-key-lit" aria-hidden="true" />{res.charged.length} charged</li>
            {res.uncharged.length > 0 && <li><span className="tonight-key-unlit" aria-hidden="true" />{res.uncharged.length} not charged</li>}
            {never > 0 && <li><span className="tonight-key-never" aria-hidden="true" />{never} never charged</li>}
            {res.idleBlocs.length > 0 && <li>{count(res.idleBlocs.length, 'PowerBloc')} idle</li>}
          </ul>
        </div>
      </div>
    </section>
  )
}
