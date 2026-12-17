import { useId, type CSSProperties } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CHAINS, chainPlan, type Chain } from './chain'

// Dream Cap Mush + alcohol on a Heating Plate makes Dream Cap Extract.
// Ratio and temperatures: https://probablystolen.org/recipes/reaction-dream-cap-extract/ (5:1),
// https://www.whisperofthehouse.com/probably-stolen/chemist (3-6x, use actual liquid, mush degrades above 50 °C),
// https://allthings.how/probably-stolen-dream-dust/ (extract destroyed above 60 °C, Solvent Recovery module).
// The numbers live in chain.ts so the shopping-list chain and this calculator agree.
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString()
const range = ([a, b]: [number, number]) => (fmt(a) === fmt(b) ? fmt(a) : `${fmt(a)}–${fmt(b)}`)
const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

/** The key "why": the ratio counts the mush itself, so extra liquid in the bottle must not be multiplied. */
function MushNotBottle({ chain }: { chain: Chain }) {
  return (
    <p className="chem-key">
      <strong>{chain.alcohol}x the mush, not the bottle.</strong> Read the {chain.mush} amount on the scanner. Other liquid in
      the bottle doesn't count, so multiplying the bottle's total volume wastes alcohol.
    </p>
  )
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
    <p className="chem-fine">
      Sources:{' '}
      {chain.sources.map((s, i) => (
        <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{host(s)}{new URL(s).pathname.replace(/\/$/, '')}</a></span>
      ))}
    </p>
  )
}

type Step = { title: string; figure: string; unit: string; tone?: string; alert?: string; why: React.ReactNode }

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="chem-steps">
      {steps.map((s) => (
        <li key={s.title} style={{ '--tone': s.tone ?? 'var(--info)' } as CSSProperties}>
          <span className="chem-step-title">{s.title}</span>
          <span className="chem-step-fig"><b>{s.figure}</b> {s.unit}</span>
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

const heatStep = (chain: Chain): Step => ({
  title: 'Heat it', figure: `${chain.heatC[0]}–${chain.heatC[1]}`, unit: '°C', tone: 'var(--warn)',
  alert: `Destroyed above ${chain.destroyC} °C`,
  why: <>The extract forms in this range and is destroyed above {chain.destroyC} °C. {chain.heatNote}</>,
})

/** "How to make it" window for an extract on the shopping list, sized from the ml still needed. */
export function MakeSteps({ name, chain, extractMl }: { name: string; chain: Chain; extractMl: number }) {
  const plan = chainPlan(chain, extractMl)
  const id = useId()
  return (
    <section className="win chem-wide" aria-labelledby={id}>
      <div className="win-title">
        <span id={id}>How to make {name}</span>
        <span className="win-meta"><b className="chem-c-info">{fmt(extractMl)}</b> ml needed</span>
      </div>
      <div className="win-body">
        <Steps steps={[
          {
            title: `Blend ${chain.raw}`, figure: range(plan.mush), unit: `ml of mush`,
            why: <>Only part of the mush becomes extract: one guide's table shows roughly {Math.round(chain.yield[0] * 100)} to{' '}
              {Math.round(chain.yield[1] * 100)}%, depending on ratio and heat. So this is an estimate; blend a little extra.</>,
          },
          {
            title: 'Add alcohol', figure: range(plan.alcohol), unit: 'ml', tone: 'var(--accent)',
            alert: `${chain.alcohol}x the mush, not the bottle`,
            why: <>Guides use {chain.alcohol}x the mush and accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x. Measure the
              mush itself on the scanner, not the bottle's total volume: other liquid in the bottle doesn't count.</>,
          },
          heatStep(chain),
          {
            title: 'Dry it', figure: 'Evaporator', unit: '',
            why: <>Drying removes the alcohol and leaves the {name}, ready for the Chem Finisher.</>,
          },
        ]} />
        <BatchTip />
        <Sources chain={chain} />
      </div>
    </section>
  )
}

/** Standalone calculator for when you already have mush in a bottle. */
export default function Extraction() {
  const id = useId()
  const chain = CHAINS['dream cap extract']
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  return (
    <section className="win chem-wide" aria-labelledby={`${id}-h`}>
      <div className="win-title"><span id={`${id}-h`}>Already have mush? Alcohol to add</span></div>
      <div className="win-body chem-extract">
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
            <b className="big-num chem-c-accent">{fmt(ml * chain.alcohol)}</b> ml of alcohol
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
        <MushNotBottle chain={chain} />
        <p className="chem-fine">{chain.heatNote}</p>
        <BatchTip />
        <Sources chain={chain} />
      </div>
    </section>
  )
}
