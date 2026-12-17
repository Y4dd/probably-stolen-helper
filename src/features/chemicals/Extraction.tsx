import { useId, type CSSProperties, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CHAINS, chainPlan, type Chain } from './chain'

// Dream Cap Mush + alcohol on a Heating Plate makes Dream Cap Extract.
// Ratio and temperatures: https://probablystolen.org/recipes/reaction-dream-cap-extract/ (5:1),
// https://www.whisperofthehouse.com/probably-stolen/chemist (3-6x, use actual liquid, mush degrades above 50 °C),
// https://allthings.how/probably-stolen-dream-dust/ (extract destroyed above 60 °C, Solvent Recovery module).
// The numbers live in chain.ts so the shopping-list chain and this calculator agree.
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString()
const range = ([a, b]: [number, number]) => (fmt(a) === fmt(b) ? fmt(a) : `${fmt(a)}–${fmt(b)}`)
// whole ml, rounded up like the shopping list (chainBuys), so the steps and the list show the same numbers
const upRange = ([a, b]: [number, number]) => range([Math.ceil(a - 1e-9), Math.ceil(b - 1e-9)])
const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export function BatchTip() {
  return (
    <details className="chem-tip">
      <summary>
        <span className="sticker tone-unverified">unverified</span> Player tip: small batches need far less alcohol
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

function Sources({ chain }: { chain: Chain }) {
  return (
    <p className="chem-fine chem-src">
      Sources:{' '}
      {chain.sources.map((s, i) => (
        <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{host(s)}{new URL(s).pathname.replace(/\/$/, '')}</a></span>
      ))}
    </p>
  )
}

type Step = { title: string; figure?: string; unit?: string; tone: string; alert?: string; why: ReactNode }

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="chem-steps">
      {steps.map((s) => (
        <li key={s.title} style={{ '--tone': s.tone } as CSSProperties}>
          <span className="chem-step-title">{s.title}</span>
          {s.figure && <span className="chem-step-fig"><b>{s.figure}</b> {s.unit}</span>}
          {s.alert && <span className="chem-step-alert">{s.alert}</span>}
          <details className="chem-why">
            <summary>Why?</summary>
            <p>{s.why}</p>
          </details>
        </li>
      ))}
    </ol>
  )
}

/** "How to make it" window for an extract on the shopping list, sized from the ml still needed. */
export function MakeSteps({ name, chain, extractMl, color, children }: {
  name: string; chain: Chain; extractMl: number; color: string; children?: ReactNode
}) {
  const plan = chainPlan(chain, extractMl)
  const id = useId()
  return (
    <section className="win chem-wide" aria-labelledby={id}>
      <div className="win-title">
        <span id={id}>How to make {name}</span>
        <span className="win-meta"><b className="tone-info">{fmt(extractMl)}</b> ml needed</span>
      </div>
      <div className="win-body">
        <Steps steps={[
          {
            title: `Blend ${chain.raw}`, figure: upRange(plan.mush), unit: 'ml of mush', tone: color,
            why: <>Only part of the mush becomes extract: one guide's table shows roughly {Math.round(chain.yield[0] * 100)} to{' '}
              {Math.round(chain.yield[1] * 100)}%, depending on ratio and heat. So this is an estimate; blend a little extra.</>,
          },
          {
            title: 'Add alcohol', figure: upRange(plan.alcohol), unit: 'ml', tone: 'var(--text)',
            alert: `${chain.alcohol}x the mush, not the bottle`,
            why: <>Guides use {chain.alcohol}x the mush and accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x. Measure the
              mush itself on the scanner, not the bottle's total volume: other liquid in the bottle doesn't count.</>,
          },
          {
            title: 'Heat it', figure: `${chain.heatC[0]}–${chain.heatC[1]}`, unit: '°C', tone: 'var(--warn)',
            alert: `Destroyed above ${chain.destroyC} °C`,
            why: <>The extract forms in this range and is destroyed above {chain.destroyC} °C. {chain.heatNote}</>,
          },
          {
            title: 'Dry it in the Evaporator', tone: 'var(--ok)',
            why: <>Drying removes the alcohol and leaves the {name}, ready for the Chem Finisher.</>,
          },
        ]} />
        {children}
        <BatchTip />
        <Sources chain={chain} />
      </div>
    </section>
  )
}

/** Calculator for when you already have mush in a bottle: its own window, or folded into the steps (`inline`). */
export default function Extraction({ inline = false }: { inline?: boolean }) {
  const id = useId()
  const chain = CHAINS['dream cap extract']
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  const calc = (
    <div className="chem-extract">
      <div className="chem-extract-in">
        <label htmlFor={`${id}-mush`}>{chain.mush} in the bottle</label>
        <span className="chem-unit-input">
          <input id={`${id}-mush`} type="number" min={0} step="any" value={Number.isFinite(mush) ? mush : ''}
            onChange={(e) => setMush(e.target.valueAsNumber)} />
          <span>ml</span>
        </span>
        <span className="chem-fine">From the scanner</span>
      </div>
      <div className="chem-extract-out" aria-live="polite">
        <p className="chem-answer">
          <b className="big-num">{fmt(ml * chain.alcohol)}</b> ml of alcohol
        </p>
        <p className="chem-fine">
          {chain.alcohol}x the mush. Guides accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x:{' '}
          {fmt(ml * chain.alcoholRange[0])} to {fmt(ml * chain.alcoholRange[1])} ml.
        </p>
      </div>
      <ul className="chem-facts">
        <li><span>Heat</span><b className="chem-c-warn">{chain.heatC[0]}–{chain.heatC[1]} °C</b>
          <span className="chem-step-alert">Destroyed above {chain.destroyC} °C</span></li>
        <li><span>Expect about</span><b>{fmt(ml * chain.yield[0])}–{fmt(ml * chain.yield[1])} ml</b><span className="chem-fine">of extract (approximate)</span></li>
      </ul>
      <p className="chem-key">
        <strong>{chain.alcohol}x the mush, not the bottle.</strong> Read the {chain.mush} amount on the scanner. Other liquid in
        the bottle doesn't count, so multiplying the bottle's total volume wastes alcohol.
      </p>
      <p className="chem-fine">{chain.heatNote}</p>
    </div>
  )

  if (inline) {
    return (
      <details className="chem-already">
        <summary>Already have {chain.mush.toLowerCase()} in a bottle? Work out the alcohol</summary>
        {calc}
      </details>
    )
  }
  return (
    <section className="win chem-wide" aria-labelledby={`${id}-h`}>
      <div className="win-title"><span id={`${id}-h`}>Already have mush? Work out the alcohol</span></div>
      <div className="win-body">
        {calc}
        <BatchTip />
        <Sources chain={chain} />
      </div>
    </section>
  )
}
