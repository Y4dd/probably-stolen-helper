// Intermediates you make yourself rather than buy, keyed by shopping-list ingredient name (lower case).
// Add an entry here to give another extract a "How to make it" chain.

export type Chain = {
  /** What you blend, e.g. "Dream Caps". */
  raw: string
  /** What blending gives you, e.g. "Dream Cap Mush". */
  mush: string
  /** Share of the mush volume that ends up as extract: an approximate range, not an exact yield. */
  yield: [number, number]
  /** Alcohol per ml of mush: recommended, and the range guides accept. */
  alcohol: number
  alcoholRange: [number, number]
  /** Heat to this range (°C); the extract is destroyed above destroyC. */
  heatC: [number, number]
  destroyC: number
  /** Extra warning shown with the heat step. */
  heatNote: string
  sources: string[]
}

export const CHAINS: Record<string, Chain> = {
  // Ratio 5:1: probablystolen.org. 3-6x, measure the mush, mush degrades above 50 °C: whisperofthehouse.com.
  // Destroyed above 60 °C, Solvent Recovery: allthings.how/probably-stolen-dream-dust.
  // Yield: one guide's table shows roughly 38-50% of mush volume becoming extract (allthings.how/probably-stolen-chemistry).
  'dream cap extract': {
    raw: 'Dream Caps',
    mush: 'Dream Cap Mush',
    yield: [0.38, 0.5],
    alcohol: 5,
    alcoholRange: [3, 6],
    heatC: [45, 50],
    destroyC: 60,
    heatNote: 'One guide says leftover mush degrades above 50 °C.',
    sources: [
      'https://probablystolen.org/recipes/reaction-dream-cap-extract/',
      'https://www.whisperofthehouse.com/probably-stolen/chemist',
      'https://allthings.how/probably-stolen-dream-dust/',
      'https://allthings.how/probably-stolen-chemistry/',
    ],
  },
}

export const chainFor = (ingredient: string): Chain | undefined => CHAINS[ingredient.trim().toLowerCase()]

/** The chain for a shopping-list row you make yourself. Chains are sized in ml, so other units are bought. */
export const rowChain = (row: { name: string; unit: string }): Chain | undefined =>
  row.unit === 'ml' ? chainFor(row.name) : undefined

export type ChainPlan = { mush: [number, number]; alcohol: [number, number] }

/** Approximate mush and alcohol (at the recommended ratio) to end up with `extractMl` of extract. */
export function chainPlan(chain: Chain, extractMl: number): ChainPlan {
  if (!(extractMl > 0)) return { mush: [0, 0], alcohol: [0, 0] }
  const mush: [number, number] = [extractMl / chain.yield[1], extractMl / chain.yield[0]]
  return { mush, alcohol: [mush[0] * chain.alcohol, mush[1] * chain.alcohol] }
}
