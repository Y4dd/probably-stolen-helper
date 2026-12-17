import { useId } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'
import { CHAINS, chainPlan, type Chain } from './chain'

// Dream Cap Mush + alcohol on a Heating Plate makes Dream Cap Extract.
// Ratio and temperatures: https://probablystolen.org/recipes/reaction-dream-cap-extract/ (5:1),
// https://www.whisperofthehouse.com/probably-stolen/chemist (3-6x, use actual liquid, mush degrades above 50 °C),
// https://allthings.how/probably-stolen-dream-dust/ (extract destroyed above 60 °C, Solvent Recovery module).
// The numbers live in chain.ts so the shopping-list chain and this calculator agree.
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString()
const range = ([a, b]: [number, number]) => (fmt(a) === fmt(b) ? fmt(a) : `${fmt(a)} to ${fmt(b)}`)
const host = (url: string) => {
  try { return new URL(url).hostname.replace(/^www\./, '') } catch { return url }
}

export function BatchTip() {
  return (
    <p className="chemicals-tip">
      <span className="sticker tone-unverified">unverified</span> <strong>Alternative (player tip):</strong> players report that splitting the mush into small batches
      and reusing the same alcohol needs far less of it, for example 4 batches of 25 ml with about 100 ml of alcohol
      instead of 500 ml at once. No guide explains why. A likely reason is that the game compares the alcohol to the
      mush that hasn't turned into extract yet, so converted batches stop counting. The only documented way to reuse
      alcohol is the Solvent Recovery module on the Evaporator.
    </p>
  )
}

function Sources({ chain }: { chain: Chain }) {
  return (
    <p className="chemicals-tag">
      Sources:{' '}
      {chain.sources.map((s, i) => (
        <span key={s}>{i > 0 && ', '}<a href={s} target="_blank" rel="noreferrer">{host(s)}{new URL(s).pathname.replace(/\/$/, '')}</a></span>
      ))}
    </p>
  )
}

/** "How to make it" steps for an extract on the shopping list, sized from the ml still needed. */
export function MakeSteps({ name, chain, extractMl }: { name: string; chain: Chain; extractMl: number }) {
  const plan = chainPlan(chain, extractMl)
  return (
    <div className="chemicals-chain">
      <p className="chemicals-chain-title">How to make {fmt(extractMl)} ml of {name}</p>
      <ol>
        <li>
          Blend {chain.raw} into {chain.mush}: about <strong>{range(plan.mush)} ml of mush</strong> (approximate: one
          guide's table shows roughly {Math.round(chain.yield[0] * 100)} to {Math.round(chain.yield[1] * 100)}% of the
          mush becoming extract, depending on ratio and heat).
        </li>
        <li>
          Add alcohol, {chain.alcohol}x the mush: about <strong>{range(plan.alcohol)} ml</strong>. Guides accept{' '}
          {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x. Measure the mush itself, not the bottle's total volume.
        </li>
        <li>
          Heat to <strong>{chain.heatC[0]} to {chain.heatC[1]} °C</strong>. The extract is destroyed above{' '}
          {chain.destroyC} °C. {chain.heatNote}
        </li>
        <li>Dry it in the Evaporator to get the extract.</li>
      </ol>
      <BatchTip />
      <Sources chain={chain} />
    </div>
  )
}

/** Standalone calculator for when you already have mush in a bottle. */
export default function Extraction() {
  const id = useId()
  const chain = CHAINS['dream cap extract']
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  return (
    <section aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>Already have {chain.mush}? Alcohol to add</h3>
      <label>
        {chain.mush} in the bottle (ml, from the scanner){' '}
        <input type="number" min={0} step="any" value={Number.isFinite(mush) ? mush : ''}
          onChange={(e) => setMush(e.target.valueAsNumber)} />
      </label>
      <ul>
        <li>
          Add <strong>{fmt(ml * chain.alcohol)} ml of alcohol</strong> ({chain.alcohol}x the mush). Guides accept{' '}
          {chain.alcoholRange[0]}x to {chain.alcoholRange[1]}x: {fmt(ml * chain.alcoholRange[0])} to{' '}
          {fmt(ml * chain.alcoholRange[1])} ml.
        </li>
        <li>Measure the mush itself, not the bottle's total volume: other liquid in the bottle doesn't count.</li>
        <li>
          Heat to <strong>{chain.heatC[0]} to {chain.heatC[1]} °C</strong>. The extract is destroyed above{' '}
          {chain.destroyC} °C; {chain.heatNote.charAt(0).toLowerCase() + chain.heatNote.slice(1)}
        </li>
        <li>Expect roughly {fmt(ml * chain.yield[0])} to {fmt(ml * chain.yield[1])} ml of extract (approximate).</li>
      </ul>
      <BatchTip />
      <Sources chain={chain} />
    </section>
  )
}
