// Recipe data model and the seeded starter set.
// Every seeded fact links to where it came from. Users can edit or delete any of it in the UI.

export type Ingredient = { name: string; amount: number; unit: string }

export type Recipe = {
  id: string
  name: string
  machine: string
  /** Ingredient amounts are per run; one run makes this many of the output. */
  ingredients: Ingredient[]
  outputPerRun: number
  outputUnit: string
  /** Free text, e.g. "overnight". Empty when no source states it. */
  time: string
  sources: string[]
  unverified: boolean
  notes: string
}

const WIKILY = 'https://wikily.gg/probably-stolen/crafting-recipes/chem-finisher'
const ALLTHINGS = 'https://allthings.how/probably-stolen-crafting-recipes/'
const BLOXODES = 'https://bloxodes.com/wiki/probably-stolen/crafting-recipes'

// Chem Finisher recipes: the three guides above agree on these input amounts and "makes 1".
// The amounts are minimums: the container must be dry and hold at least this much, and the
// share of the main chemical decides the purity grade. No source gives a run time.
function finisher(id: string, name: string, input: string, ml: number, notes = ''): Recipe {
  return {
    id,
    name,
    machine: 'Chem Finisher',
    ingredients: [{ name: input, amount: ml, unit: 'ml' }],
    outputPerRun: 1,
    outputUnit: 'item',
    time: '',
    sources: [WIKILY, ALLTHINGS, BLOXODES],
    unverified: false,
    notes,
  }
}

export const SEED_RECIPES: Recipe[] = [
  finisher('dream-dust', 'Vial of "Dream Dust"', 'Dream Cap Extract', 2,
    'Extract comes from blended Dream Caps heated in alcohol, then dried in the Evaporator. Guides give no exact cap count.'),
  finisher('nightmare-dust', 'Vial of "Nightmare Dust"', 'Nightmare Extract', 4),
  finisher('caffeine-pill', 'Caffeine Pill', 'Caffeine', 5,
    'Caffeine comes from blended Coffee Beans heated (80 °C or more), then dried in the Evaporator. Guides give no exact bean count.'),
  finisher('zyanide-pill', 'Zyanide Pill', 'Zyanide', 0.6),
  finisher('birth-control-pill', 'Birth Control Pill', 'Contraceptive Hormones', 0.1),
  finisher('phanta-pill', 'Phanta Pill', 'Phanta', 0.5,
    'How to make Phanta itself is not documented; the in-game manual says it degrades above 130 °C.'),
  finisher('nomore-injector', 'Nomore Injector', 'Nomore', 4,
    'Nomore, per one guide only (noobfeed.com/articles/probably-stolen-nomore-injectors): Dream Cap Extract reacted with an equal part of Reducing Agent and a quarter part of Lipobond Agent at 45-55 °C, then filtered and dried.'),
  {
    id: 'gunpowder',
    name: 'Gunpowder',
    machine: 'Chem Finisher',
    ingredients: [{ name: 'Gunpowder mix (Saltpeter, Charcoal, Sulfur 15:3:2)', amount: 50, unit: 'ml' }],
    outputPerRun: 1,
    outputUnit: 'item',
    time: '',
    sources: [WIKILY],
    unverified: true,
    notes:
      'Only one source. The item has 10 to 60 uses depending on purity (60 at 99%, refused under 45%). Whether 15:3:2 is by volume is not stated.',
  },
]
