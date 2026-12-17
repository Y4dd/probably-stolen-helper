import { useId, type CSSProperties, type ReactNode } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { Icon } from '../../lib/Icon'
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

function BatchTip() {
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
    <p className="fine chem-src">
      Sources:{' '}
      {chain.sources.map((s, i) => (
        <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{host(s)}{new URL(s).pathname.replace(/\/$/, '')}</a></span>
      ))}
    </p>
  )
}

type Step = { title: string; figure?: string; unit?: string; tone?: 'warn' | 'danger'; alert?: string; why: ReactNode }

/** "How to make it" window for an extract on the shopping list, sized from the ml still needed. Each step opens its reason. */
export function MakeSteps({ name, chain, extractMl, color }: { name: string; chain: Chain; extractMl: number; color: string }) {
  const plan = chainPlan(chain, extractMl)
  const id = useId()
  const steps: Step[] = [
    {
      title: `Blend ${chain.raw}`, figure: upRange(plan.mush), unit: 'ml of mush',
      why: <>Only part of the mush becomes extract: one guide's table shows roughly {Math.round(chain.yield[0] * 100)} to{' '}
        {Math.round(chain.yield[1] * 100)}%, depending on ratio and heat. So this is an estimate; blend a little extra.</>,
    },
    {
      title: 'Add alcohol', figure: upRange(plan.alcohol), unit: 'ml', tone: 'warn',
      alert: `${chain.alcohol}x the mush, not the bottle`,
      why: <>Guides use {chain.alcohol}x the mush and accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x. Measure the
        mush itself on the scanner, not the bottle's total volume: other liquid in the bottle doesn't count.</>,
    },
    {
      title: 'Heat it', figure: `${chain.heatC[0]}–${chain.heatC[1]}`, unit: '°C', tone: 'danger',
      alert: `Destroyed above ${chain.destroyC} °C`,
      why: <>The extract forms in this range and is destroyed above {chain.destroyC} °C. {chain.heatNote}</>,
    },
    {
      title: 'Dry it in the Evaporator',
      why: <>Drying removes the alcohol and leaves the {name}, ready for the Chem Finisher.</>,
    },
  ]
  return (
    <section className="win" aria-labelledby={id}>
      <div className="win-title">
        <span id={id}>How to make {name}</span>
        <span className="win-meta">
          <i className="swatch" style={{ '--swatch': color } as CSSProperties} aria-hidden="true" /> <b className="tone-info">{fmt(extractMl)}</b> ml needed
        </span>
      </div>
      <div className="win-body is-flush">
        <ol className="rows chem-steps">
          {steps.map((s, i) => (
            <li key={s.title}>
              <details>
                <summary className="row">
                  <span className="chem-step-n" aria-hidden="true">{i + 1}</span>
                  <span className="row-main chem-step-what">
                    <b>{s.title}</b>
                    {s.alert && <span className={`sticker is-filled tone-${s.tone}`}>{s.alert}</span>}
                  </span>
                  {s.figure && <span className="chem-step-fig"><b>{s.figure}</b> {s.unit}</span>}
                  <span className="chem-step-why">Why <Icon name="chevron" size={16} /></span>
                </summary>
                <p className="fine">{s.why}</p>
              </details>
            </li>
          ))}
        </ol>
        <Sources chain={chain} />
      </div>
    </section>
  )
}

/** Calculator for mush you already have in a bottle. `sources` is off when a steps window for the same extract already lists them. */
export default function Extraction({ id, sources = true }: { id?: string; sources?: boolean }) {
  const uid = useId()
  const chain = CHAINS['dream cap extract']
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  return (
    <section className="win chem-calc" id={id} aria-labelledby={`${uid}-h`}>
      <div className="win-title"><span id={`${uid}-h`}>Already have mush? Work out the alcohol</span></div>
      <div className="win-body">
        <div className="chem-band">
          <div className="field">
            <label htmlFor={`${uid}-mush`}>{chain.mush} in the bottle</label>
            <span className="chem-unit-input">
              <input id={`${uid}-mush`} type="number" min={0} step="any" inputMode="decimal" value={Number.isFinite(mush) ? mush : ''}
                onChange={(e) => setMush(e.target.valueAsNumber)} />
              <span>ml</span>
            </span>
            <span className="fine">The amount the scanner shows</span>
          </div>
          <div className="chem-answer" aria-live="polite">
            <span className="label">Add</span>
            <p><b className="big-num">{fmt(ml * chain.alcohol)}</b> ml of alcohol</p>
            <p className="fine">
              {chain.alcohol}x the mush. Guides accept {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x:{' '}
              {fmt(ml * chain.alcoholRange[0])} to {fmt(ml * chain.alcoholRange[1])} ml.
            </p>
          </div>
          <div className="stats">
            <div className="stat tone-warn">
              <span className="label">Heat</span>
              <b>{chain.heatC[0]}–{chain.heatC[1]} °C</b>
              <span className="sticker is-filled tone-danger">Destroyed above {chain.destroyC} °C</span>
            </div>
            <div className="stat">
              <span className="label">Expect about</span>
              <b>{fmt(ml * chain.yield[0])}–{fmt(ml * chain.yield[1])} ml</b>
              <span className="fine">of extract (approximate)</span>
            </div>
          </div>
        </div>
        <div className="callout tone-warn">
          <p>
            <strong>{chain.alcohol}x the mush, not the bottle.</strong> Read the {chain.mush} amount on the scanner. Other liquid in
            the bottle doesn't count, so multiplying the bottle's total volume wastes alcohol.
          </p>
          <p className="fine">{chain.heatNote}</p>
        </div>
        <BatchTip />
        {sources && <Sources chain={chain} />}
      </div>
    </section>
  )
}
