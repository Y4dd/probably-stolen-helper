import { useId, type CSSProperties, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CHAINS, chainPlan, type Chain } from './chain'
import { SourceLink, SourceLinks } from '../../lib/sources'

// Dream Cap Mush + alcohol on a Heating Plate makes Dream Cap Extract.
// Ratio and temperatures: https://probablystolen.org/recipes/reaction-dream-cap-extract/ (5:1),
// https://www.whisperofthehouse.com/probably-stolen/chemist (3-6x, use actual liquid, mush degrades above 50 °C),
// https://allthings.how/probably-stolen-dream-dust/ (extract destroyed above 60 °C, Solvent Recovery module).
// The numbers live in chain.ts so the shopping-list chain and this calculator agree.
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString()
const range = ([a, b]: [number, number]) => (fmt(a) === fmt(b) ? fmt(a) : `${fmt(a)}–${fmt(b)}`)
// whole ml, rounded up like the shopping list (chainBuys), so the steps and the list show the same numbers
const upRange = ([a, b]: [number, number]) => range([Math.ceil(a - 1e-9), Math.ceil(b - 1e-9)])

/** The tab's one heat figure: the range guides give, then each source's own upper limit, with its link. */
function HeatLimits({ chain }: { chain: Chain }) {
  const byUrl = (part: string) => chain.sources.find((u) => u.includes(part))
  const site = (url: string | undefined) => (url ? <SourceLink url={url} /> : 'One guide')
  // heatNote reads "One guide says leftover mush degrades above 50 °C."; the site name replaces "One guide says"
  const mushLimit = chain.heatNote.replace(/^One guide says\s*/i, '').replace(/\.$/, '')
  return (
    <ul className="chem-limits fine">
      <li>{site(byUrl('dream-dust'))}: extract destroyed above {chain.destroyC}&nbsp;°C</li>
      <li>{site(byUrl('whisperofthehouse'))}: {mushLimit}</li>
    </ul>
  )
}

const differ = <span className="sticker tone-unverified" title="The guides give different upper limits">Sources differ</span>

export function BatchTip() {
  return (
    <details className="fold chem-tip">
      <summary>
        <span className="chem-tip-title">
          <span>Tip: small batches need far less alcohol</span>
          <span className="sticker tone-unverified">unverified</span>
        </span>
      </summary>
      <p>
        Players report that splitting the mush into small batches and reusing the same alcohol needs far less of it:
        4 batches of 25 ml with about 100 ml of alcohol instead of 500 ml at once. No guide explains why; a likely reason is
        that the game compares the alcohol only to mush that hasn't turned into extract yet. The only documented way to
        reuse alcohol is the Solvent Recovery module on the Evaporator.
      </p>
    </details>
  )
}

type Step = { title: string; figure?: string; unit?: string; tag?: ReactNode; why: ReactNode }

/**
 * "How to make" window for an extract on the shopping list, sized from the ml still needed: the steps in one strip,
 * left to right on wide screens. Each step opens its reason.
 */
export function MakeSteps({ id: anchor, name, chain, extractMl, color }: { id?: string; name: string; chain: Chain; extractMl: number; color: string }) {
  const plan = chainPlan(chain, extractMl)
  const id = useId()
  const steps: Step[] = [
    {
      title: `Blend ${chain.raw}`, figure: upRange(plan.mush), unit: 'ml of mush',
      why: <>Only part of the mush becomes extract: one guide's table shows roughly {Math.round(chain.yield[0] * 100)} to{' '}
        {Math.round(chain.yield[1] * 100)}%, depending on ratio and heat. So this is an estimate; blend a little extra.</>,
    },
    {
      title: 'Add alcohol', figure: upRange(plan.alcohol), unit: `ml, ${chain.alcohol}x the mush`,
      why: <>Guides use {chain.alcohol}x the mush and accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x. Measure the
        mush itself on the scanner, not the bottle's total volume: other liquid in the bottle doesn't count.</>,
    },
    {
      title: 'Heat it', figure: `${chain.heatC[0]}–${chain.heatC[1]}`, unit: '°C',
      tag: <>{differ}<HeatLimits chain={chain} /></>,
      why: <>The extract forms in this range. Above it, the guides give different limits: each is listed under the figure.</>,
    },
    {
      title: 'Dry it in the Evaporator',
      why: <>Drying removes the alcohol and leaves the {name}, ready for the Chem Finisher.</>,
    },
  ]
  return (
    <section className="win chem-how" id={anchor} aria-labelledby={id}>
      <div className="win-title">
        <span id={id}>How to make {name}</span>
        <span className="win-meta">
          <i className="swatch" style={{ '--swatch': color } as CSSProperties} aria-hidden="true" /> <b className="tone-info">{fmt(extractMl)}</b> ml needed
        </span>
      </div>
      <div className="win-body is-flush">
        <ol className="chem-steps">
          {steps.map((s, i) => (
            <li key={s.title} className="chem-step">
              <span className="chem-step-n" aria-hidden="true">{i + 1}</span>
              <b className="chem-step-title">{s.title}</b>
              {s.figure && <span className="fig chem-step-fig"><b>{s.figure}</b> {s.unit}</span>}
              {s.tag && <span className="chem-step-tag">{s.tag}</span>}
              <details className="fold chem-step-why">
                <summary>Why</summary>
                <div className="fine">{s.why}</div>
              </details>
            </li>
          ))}
        </ol>
        <div className="chem-calc-foot chem-how-foot">
          <BatchTip />
          <p className="fine chem-src"><span>Sources</span> <SourceLinks urls={chain.sources} /></p>
        </div>
      </div>
    </section>
  )
}

/**
 * Calculator for mush you already have in a bottle: the mush and the alcohol to add on one line, heat and what to expect
 * on the next. `steps` is on when a steps window for the same extract is on the page: that window shows the heat, the
 * batch tip and the sources, so they are said once.
 */
export default function Extraction({ id, steps = false }: { id?: string; steps?: boolean }) {
  const uid = useId()
  const chain = CHAINS['dream cap extract']
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  return (
    <section className="win chem-calc" id={id} aria-labelledby={`${uid}-h`}>
      <div className="win-title"><span id={`${uid}-h`}>Dream Dust: alcohol for your mush</span></div>
      <div className="win-body">
        <div className="chem-calc-main">
          <div className="chem-calc-in">
            <label className="label" htmlFor={`${uid}-mush`}>Mush in the bottle</label>
            <span className="chem-unit-input">
              <input id={`${uid}-mush`} type="number" min={0} step="any" inputMode="decimal" value={Number.isFinite(mush) ? mush : ''}
                aria-describedby={`${uid}-scan ${uid}-rule`} onChange={(e) => setMush(e.target.valueAsNumber)} />
              <span>ml</span>
            </span>
            <span className="fine" id={`${uid}-scan`}>As the scanner shows it</span>
          </div>
          <div className="chem-answer" aria-live="polite">
            <span className="label">Add</span>
            <p><b className="big-num">{fmt(ml * chain.alcohol)}</b> <span>ml of alcohol</span></p>
            <span className="fine">
              Guides accept {chain.alcoholRange[0]}x–{chain.alcoholRange[1]}x: {fmt(ml * chain.alcoholRange[0])}–{fmt(ml * chain.alcoholRange[1])} ml
            </span>
          </div>
          <div className="chem-expect">
            <span className="label">Expect about</span>
            <p><b>{fmt(ml * chain.yield[0])}–{fmt(ml * chain.yield[1])} ml</b></p>
            <span className="fine">of extract</span>
          </div>
          <p className="chem-rule" id={`${uid}-rule`}>
            <strong>{chain.alcohol}x the mush, not the bottle:</strong> other liquid in the bottle doesn't count.
          </p>
        </div>
        {!steps && (
          <div className="chem-heat">
            <div className="chem-heat-fig">
              <span className="label">Heat</span>
              <b>{chain.heatC[0]}–{chain.heatC[1]} °C</b>
            </div>
            <div className="chem-heat-limits">
              {differ}
              <HeatLimits chain={chain} />
            </div>
          </div>
        )}
        {!steps && (
          <div className="chem-calc-foot">
            <BatchTip />
            <p className="fine chem-src"><span>Sources</span> <SourceLinks urls={chain.sources} /></p>
          </div>
        )}
      </div>
    </section>
  )
}
