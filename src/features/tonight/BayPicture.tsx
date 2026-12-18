// The player's Machine Bay as a small, read-only picture beside the night's verdict. Every figure comes from the
// Bay's own functions (bayPower, results); nothing is worked out here.
import type { CSSProperties } from 'react'
import { dims, isExample, normalizeStore, PRESETS, shapeCells, STORE_KEY, type Bay } from '../bay/model'
import { colorOfPart } from '../../lib/partColor'
import { partNo } from '../../lib/partNo'
import { results } from '../bay/results'
import { Icon } from '../../lib/Icon'
import { bayPower } from '../../lib/bayPower'

/** The active bay from storage; null when none is stored or it can't be read (same rule as summary.ts). */
export function readBay(get: (key: string) => string | null): Bay | null {
  try {
    const raw = get(STORE_KEY)
    if (raw === null) return null
    const store = normalizeStore(JSON.parse(raw), () => ({ bays: [], active: 0 }))
    return store.bays[store.active] ?? null
  } catch {
    return null
  }
}

const vars = (v: Record<string, string | number>) => v as CSSProperties

// Drawn like the Bay's own grid (floor, gridlines, a block per part in its hue), sized by the column it sits in.
// Fill = which part it is; green edge = charged by a PowerBloc (the Bay's rule); faded = never takes a charge.
// hint = a machine pointed at in "What runs short": it keeps its light and the rest step back.
function Picture({ bay, charged, hint }: { bay: Bay; charged: Set<string>; hint: string | null }) {
  return (
    <span className={`tonight-board${bay.w <= 16 ? ' has-names' : ''}${hint ? ' has-hint' : ''}`} style={vars({ '--cols': bay.w, '--rows': bay.h })}>
      {bay.items.map((it) => {
        const d = dims(it)
        const state = (it.kind === 'bloc' ? 'is-bloc' : it.kind === 'other' ? 'is-other' : charged.has(it.uid) ? 'is-lit' : 'is-unlit') + (it.uid === hint ? ' is-hint' : '')
        const box = vars({ '--x': it.x, '--y': it.y, '--w': d.w, '--h': d.h, '--part': colorOfPart(it) })
        // masked (non-rectangular) parts are drawn cell by cell; the rest as one block
        return it.cells ? (
          <span key={it.uid} className={`tonight-part is-masked ${state}`} style={box}>
            {shapeCells(it).map(([x, y]) => <span key={`${x},${y}`} style={vars({ '--x': x, '--y': y })} />)}
          </span>
        ) : (
          <span key={it.uid} className={`tonight-part ${state}`} style={box}>
            {d.w * d.h >= 6 && Math.min(d.w, d.h) >= 2 && <span className="tonight-part-name">{it.name + partNo(bay.items, it)}</span>}
          </span>
        )
      })}
    </span>
  )
}

/** draw = Energy's total kJ draw, compared against only when the bay's own parts carry no power need. */
export default function BayPicture({ bay, draw, hint }: { bay: Bay | null; draw: number | null; hint: string | null }) {
  if (!bay) {
    // the empty floor of the usual bay, so the card keeps its shape; the page's one loader is in the verdict
    const ghost = PRESETS[0]
    return (
      <section className="win tonight-bay" aria-labelledby="tonight-bay">
        <h3 className="win-title" id="tonight-bay">Machine Bay</h3>
        <div className="win-body is-flush">
          <div className="tonight-floor is-empty">
            <span className="tonight-board" style={vars({ '--cols': ghost.w, '--rows': ghost.h })} aria-hidden="true" />
            <div className="tonight-ghost">
              <p>Your bay appears here</p>
              <button type="button" className="link" onClick={() => { location.hash = '#bay' }}>or lay it out by hand</button>
            </div>
          </div>
        </div>
      </section>
    )
  }

  const res = results(bay)
  const example = isExample(bay)
  const need = bayPower(bay.items).need
  const lit = res.charged.length > 0
  const bloc = bay.items.find((it) => it.kind === 'bloc')
  return (
    <section className="win tonight-bay" aria-labelledby="tonight-bay">
      <div className="win-title">
        <h3 id="tonight-bay">{example ? 'Example bay' : bay.name}</h3>
        {/* the total is what the bay makes, not a state: text colour (Power words) */}
        <span className="win-meta"><b>{res.kj.toLocaleString()}</b> kJ a night</span>
      </div>
      <div className="win-body is-flush">
        {/* the picture is a pointer shortcut to the same place as the row under it; keyboard and readers use the row */}
        <a className="tonight-floor" href="#bay" tabIndex={-1} aria-hidden="true">
          <Picture bay={bay} charged={new Set(res.charged.map((r) => r.item.uid))} hint={hint} />
        </a>
        <ul className="rows">
          <li>
            <a className="row tonight-open" href="#bay">
              <span className="row-main">
                <span className="tonight-open-name">{example ? 'Lay out your own' : 'Open Machine Bay'}</span>
                {example ? (
                  <span className="fine">This is the built-in example, not your bay.</span>
                ) : (
                  <span className="fine tonight-key">
                    {need === 0 && draw !== null && (
                      <span>{res.kj >= draw ? 'Covers' : 'Short of'} the {draw.toLocaleString()} kJ your machines draw in Energy</span>
                    )}
                    {/* the key to the picture, in words only: the figures live in the verdict and What runs short */}
                    {bloc && <span><i style={vars({ '--part': colorOfPart(bloc) })} aria-hidden="true" />PowerBloc</span>}
                    {lit &&<span><i className="tonight-key-lit" aria-hidden="true" />Charged</span>}
                    {res.uncharged.length > 0 && <span><i className="tonight-key-unlit" aria-hidden="true" />Not charged</span>}
                    {bay.items.some((it) => it.kind === 'other') && <span><i className="tonight-key-never" aria-hidden="true" />Never charged</span>}
                  </span>
                )}
              </span>
              <Icon name="arrow" size={16} className="row-go" />
            </a>
          </li>
        </ul>
      </div>
    </section>
  )
}
