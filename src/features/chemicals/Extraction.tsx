import { useId } from 'react'
import { useLocalStorage } from '../../lib/useLocalStorage'

// Dream Cap Mush + alcohol on a Heating Plate makes Dream Cap Extract.
// Ratio and temperatures: https://probablystolen.org/recipes/reaction-dream-cap-extract/ (5:1),
// https://www.whisperofthehouse.com/probably-stolen/chemist (3-6x, use actual liquid, mush degrades above 50 °C),
// https://allthings.how/probably-stolen-dream-dust/ (extract destroyed above 60 °C, Solvent Recovery module).
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString()

export default function Extraction() {
  const id = useId()
  const [mush, setMush] = useLocalStorage<number>('chemicals:mush', 100)
  const ml = Number.isFinite(mush) && mush > 0 ? mush : 0

  return (
    <section aria-labelledby={`${id}-h`}>
      <h3 id={`${id}-h`}>Dream Cap extraction</h3>
      <label>
        Dream Cap Mush in the bottle (ml, from the scanner){' '}
        <input type="number" min={0} step="any" value={mush} onChange={(e) => setMush(e.target.valueAsNumber)} />
      </label>
      <ul>
        <li>
          Add <strong>{fmt(ml * 5)} ml of alcohol</strong> (5x the mush). Guides accept 3x to 6x: {fmt(ml * 3)} to {fmt(ml * 6)} ml.
        </li>
        <li>Measure the mush itself, not the bottle's total volume: other liquid in the bottle doesn't count.</li>
        <li>Heat to <strong>45 to 50 °C</strong>. The extract is destroyed above 60 °C; one guide says leftover mush degrades above 50 °C.</li>
      </ul>
      <details>
        <summary>Cooking in batches (player tip, unverified)</summary>
        <p>
          Players report that splitting the mush into small batches and reusing the same alcohol needs far less of it,
          for example 4 batches of 25 ml with about 100 ml of alcohol instead of 500 ml at once. No guide explains why.
          A likely reason is that the game compares the alcohol to the mush that hasn't turned into extract yet, so
          converted batches stop counting. The only documented way to reuse alcohol is the Solvent Recovery module on the Evaporator.
        </p>
      </details>
    </section>
  )
}
