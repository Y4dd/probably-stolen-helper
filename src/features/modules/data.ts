// Module data for Probably Stolen. Every number carries the key of the page it came from (see SOURCES).
// Stats are the module's Performance / Efficiency / Quality in percent, before the machine's own weighting.
// Where pages disagree the value is marked unverified and the other figure is in `note`.

export const SOURCES = {
  allthings: { title: 'allthings.how: Modules guide', url: 'https://allthings.how/probably-stolen-modules/' },
  gamertw: { title: 'gamertw: Machines (game data 1.0.0.12)', url: 'https://probablystolen.gamertw.com/machines' },
  psgModules: { title: 'probably-stolen.guide: Modules (1.0.1.5)', url: 'https://probably-stolen.guide/en/guides/modules' },
  psgMachines: { title: 'probably-stolen.guide: Machines (1.0.1.5)', url: 'https://probably-stolen.guide/en/guides/machines' },
  gamesgg: {
    title: 'games.gg: Modules guide',
    url: 'https://games.gg/probably-stolen-cyberpunk-shopkeeper-sim/guides/probably-stolen-modules-guide-which-modules-to-get-and-why/',
  },
  psGuide: { title: 'probablystolenguide.com: Machine modules', url: 'https://probablystolenguide.com/guides/machine-modules/' },
  psWiki: { title: 'probablystolens.wiki: Modules guide', url: 'https://probablystolens.wiki/guides/modules-guide' },
  save: { title: 'Game save files (build 100-Rev13), checked against the game\'s own per-module results', url: 'https://github.com/Y4dd/probably-stolen-helper/blob/main/docs/save-file.md' },
} as const
export type SourceKey = keyof typeof SOURCES

export type Stats = { p: number; e: number; q: number }

export type ModuleType = {
  id: string
  name: string
  stats: Stats
  value: number // base value in credits, not a shop price
  where: string
  sources: SourceKey[]
  unverified?: boolean
  note?: string
}

export const MODULES: ModuleType[] = [
  { id: 'performance', name: 'Performance', stats: { p: 16, e: 0, q: 0 }, value: 70, where: 'Dr. Jackson, Underground Exchange, Scav Addict', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'efficiency', name: 'Efficiency', stats: { p: 0, e: 16, q: 0 }, value: 70, where: 'Dr. Jackson, Underground Exchange, Scav Addict', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'quality', name: 'Quality', stats: { p: 0, e: 0, q: 8 }, value: 70, where: 'Dr. Jackson, Underground Exchange, Scav Addict', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'overclock', name: 'Overclock', stats: { p: 36, e: -44, q: 0 }, value: 100, where: 'Dr. Jackson (Jackson Investment II), engineering crates', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'eco', name: 'Eco', stats: { p: -16, e: 32, q: 0 }, value: 100, where: 'Dr. Jackson (Jackson Investment II), engineering crates', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'refinement', name: 'Refinement', stats: { p: -8, e: -15, q: 25 }, value: 100, where: 'Dr. Jackson (Jackson Investment II), engineering crates', sources: ['allthings', 'psgModules', 'psGuide'] },
  { id: 'streamlining', name: 'Streamlining', stats: { p: 8, e: 25, q: -16 }, value: 125, where: 'Not listed', sources: ['gamesgg', 'psgModules'], unverified: true, note: 'Only two guides list it.' },
  { id: 'neural-capped', name: 'Neural Core (Capped)', stats: { p: 100, e: -100, q: 50 }, value: 250, where: 'Engineering crates, Underground Exchange (rare); contraband', sources: ['allthings', 'psGuide'] },
  { id: 'neural-uncapped', name: 'Neural Core (Uncapped)', stats: { p: 200, e: -100, q: 100 }, value: 1500, where: 'Hypertech Smuggler (Wild\'s network); contraband', sources: ['allthings', 'psWiki', 'psGuide'] },
  { id: 'corrupted', name: 'Corrupted', stats: { p: 15, e: -15, q: 0 }, value: 45, where: 'Stuck in salvaged machines. One Common Electronic Part turns it into a random P, E or Q module', sources: ['save', 'allthings', 'psWiki'], note: 'Guides list −8 P −5 E; every corrupted module in the saves checked is +15 P −15 E.' },
]

// Random traits a module can roll from day 21, up to two per module (allthings, psGuide).
export type Trait = 'premium' | 'inferior' | 'overcharged' | 'degrading' | 'learning' | 'negative-feedback' | 'top-mount' | 'side-mount' | 'receiver' | 'support-node'
export const TRAITS: { id: Trait; name: string; text: string; unverified?: boolean }[] = [
  { id: 'premium', name: 'Premium', text: 'Base stats ×1.2, penalties too.' },
  { id: 'inferior', name: 'Inferior', text: 'Base stats ×0.8.' },
  { id: 'overcharged', name: 'Overvolted', text: 'Base stats ×2. Each use has a 10% chance to ruin it. Guides call it Overcharged.' },
  { id: 'degrading', name: 'Degrading', text: 'Base stats ×2 when new, then each positive stat drops 1 per use.' },
  { id: 'learning', name: 'Learning Algorithm', text: 'Grows 1 per use, up to twice its starting stats; penalties climb to 0. Counted here fully trained.' },
  { id: 'negative-feedback', name: 'Negative Feedback', text: 'Positive stats ×1.25, but takes a quarter of touching modules\' penalties.' },
  { id: 'top-mount', name: 'Top Mount', text: '+20% of its stats while touching the top edge of the bay.' },
  { id: 'side-mount', name: 'Side Mount', text: '+20% of its stats while touching the left edge (the right edge does nothing).' },
  { id: 'receiver', name: 'Receiver', text: '+10% of its stats for each node it touches.' },
  { id: 'support-node', name: 'Support Node', text: 'On a node: the node gains 20% of the touching modules\' stats, penalties too.' },
]
export const TRAIT_NOTES = 'Every trait above was checked against save files: the game\'s own per-module results match these rules. Mount and Receiver bonuses scale penalties too.'

export type Shape = 'normal' | 'weak' | 'strong'
export const SHAPES: { id: Shape; name: string; mult: number; text: string }[] = [
  { id: 'normal', name: 'Normal shape', mult: 1, text: 'Full stats.' },
  { id: 'weak', name: 'Small shape', mult: 0.75, text: 'Basic modules with 3 cells have 75% of the stats (seen in saves).' },
  { id: 'strong', name: 'Big shape', mult: 1.25, text: 'Advanced modules with 5 cells have 125% (seen in saves).' },
]

// One target: a result the player wants, and the stat total (in module %, before machine weighting) that reaches it.
export type Target = { label: string; stat: 'p' | 'q'; need: number; unverified?: boolean }

export type Machine = {
  id: string
  name: string
  power: number // kJ a night with no modules
  weight: Stats // how much of each module % reaches the machine (0 = does nothing)
  does: { p: string; e: string; q: string }
  targets: Target[]
  bay: 'standard' | 'evaporator'
  sources: SourceKey[]
  note?: string
}

const E = 'Lowers power use.'
const NONE = 'Does nothing here.'

// Keycard work needed (gamertw): the Performance that finishes a card in N nights, worked out from 33 work a night.
export const KEYCARDS = [
  { name: 'Service', work: 75 },
  { name: 'Medical / Engineering', work: 100 },
  { name: 'Security', work: 125 },
  { name: 'Command', work: 150 },
]

export const MACHINES: Machine[] = [
  {
    id: 'water-purifier', name: 'Water Purifier', power: 4, weight: { p: 1, e: 1, q: 1 }, bay: 'standard',
    does: { p: 'More water cleaned each night.', e: E, q: 'Raises the purity it can reach.' },
    targets: [
      { label: '99.16% purity', stat: 'q', need: 15 },
      { label: '99.36% purity', stat: 'q', need: 25 },
      { label: '99.65% purity', stat: 'q', need: 50 },
      { label: '99.8% purity', stat: 'q', need: 75 },
      { label: 'Pure Water (99.9%)', stat: 'q', need: 100 },
      { label: '100% purity', stat: 'q', need: 200 },
    ],
    sources: ['gamertw', 'gamesgg', 'psGuide'],
    note: 'Below Quality 15 it tops out at 99.01%. gamertw says raw Quality counts, though the in-game tooltip shows a 0.5 ratio.',
  },
  {
    id: 'moisture-farm', name: 'Moisture Farm', power: 6, weight: { p: 1, e: 1, q: 1 }, bay: 'standard',
    does: { p: '+8.5 ml a night per 1% (850 ml base).', e: E, q: 'Raises the water grade.' },
    targets: [
      { label: 'Basewater', stat: 'q', need: 50 },
      { label: 'High-Quality water', stat: 'q', need: 100 },
      { label: 'Pure water', stat: 'q', need: 150 },
    ],
    sources: ['gamertw', 'psGuide'],
    note: 'With no Quality it makes Ghostwater. Farms share air: 2 farms make 80% each, 3 make 67%, 4 make 57%.',
  },
  {
    id: 'furnace', name: 'Furnace', power: 8, weight: { p: 0, e: 1, q: 1 }, bay: 'standard',
    does: { p: NONE, e: E, q: 'One ingot purity level per 100 (rounded down).' },
    targets: [
      { label: '+1 purity level (or a Flux Smelting Agent)', stat: 'q', need: 100 },
      { label: '+2 purity levels', stat: 'q', need: 200 },
      { label: '+3 purity levels (2 scrap → Very High)', stat: 'q', need: 300 },
    ],
    sources: ['gamertw', 'psgMachines', 'allthings'],
    note: '1 scrap + 1 ore reaches Perfect at Quality 300; 2 ore reaches it at 200.',
  },
  {
    id: 'alarm-system', name: 'Alarm System', power: 4, weight: { p: 1, e: 1, q: 0 }, bay: 'standard',
    does: { p: '+1% burglary stop chance per 1% (51% base).', e: E, q: NONE },
    targets: [
      { label: '75% stop chance', stat: 'p', need: 24 },
      { label: 'Stops every burglary', stat: 'p', need: 49 },
    ],
    sources: ['gamertw', 'gamesgg'],
    note: 'Only one alarm counts, on nights without insurance.',
  },
  {
    id: 'cryptographic-desequencer', name: 'Cryptographic Desequencer', power: 10, weight: { p: 1, e: 1, q: 0 }, bay: 'standard',
    does: { p: '+1 work a night per 3.03% (33 base).', e: E, q: NONE },
    targets: [], // filled from KEYCARDS below
    sources: ['gamertw'],
  },
  {
    id: '3d-printer', name: '3D Printer', power: 8, weight: { p: 1, e: 1, q: 0.25 }, bay: 'standard',
    does: { p: 'Prints faster (24 work a night base).', e: E, q: 'Print quality on items that have one, at a quarter.' },
    targets: [],
    sources: ['gamertw', 'gamesgg', 'psWiki'],
  },
  {
    id: 'hydroponic-system', name: 'Hydroponic System', power: 8, weight: { p: 0.5, e: 1, q: 0.5 }, bay: 'standard',
    does: { p: 'More grow work a night, at half.', e: E, q: 'Bigger harvests, at half.' },
    targets: [
      { label: 'First 1% yield bonus', stat: 'q', need: 2, unverified: true },
      { label: '9 grow work a night (from 8)', stat: 'p', need: 25 },
    ],
    sources: ['gamesgg', 'psgModules', 'psGuide'],
  },
  {
    id: 'dna-manipulator', name: 'DNA Manipulator', power: 12, weight: { p: 0.5, e: 1, q: 0.5 }, bay: 'standard',
    does: { p: 'Works faster, at half.', e: E, q: 'Better success chance, at half.' },
    targets: [],
    sources: ['gamesgg', 'psGuide'],
  },
  {
    id: 'mirage-projector', name: 'Mirage Projector', power: 16, weight: { p: 0.25, e: 1, q: 0.5 }, bay: 'standard',
    does: { p: 'Store appeal, at a quarter.', e: E, q: 'Store appeal, at half.' },
    targets: [],
    sources: ['gamertw', 'gamesgg'],
    note: 'Adds 100 + Quality/2 + Performance/4 appeal while on. Two projectors do not stack.',
  },
  {
    id: 'evaporator', name: 'Evaporator', power: 6, weight: { p: 1, e: 1, q: 1 }, bay: 'evaporator',
    does: { p: '+3 ml a night per 1% (300 ml base).', e: E, q: 'Share of the vapour caught in a second container.' },
    targets: [
      { label: 'Recover half the liquid', stat: 'q', need: 50 },
      { label: 'Recover all of it', stat: 'q', need: 100 },
    ],
    sources: ['gamertw', 'psGuide'],
    note: 'Without Quality the evaporated liquid is lost.',
  },
  {
    id: 'agewell', name: 'AgeWell', power: 24, weight: { p: 0, e: 1, q: 1 }, bay: 'standard',
    does: { p: 'Lowers power use, like Efficiency.', e: E, q: '+1 aging day a night per 125.' },
    targets: [
      { label: '2 aging days a night', stat: 'q', need: 125 },
      { label: '3 aging days a night', stat: 'q', need: 250 },
    ],
    sources: ['gamertw', 'psGuide'],
  },
]

// Desequencer targets from the keycard table: the least whole Performance % that finishes each card in N nights.
export function desequencerNeed(work: number, nights: number): number | null {
  const perNight = Math.ceil(work / nights)
  if (perNight <= 33) return 0
  // work a night = floor(33 × (1 + P/100)); find the least whole P
  return Math.ceil(((perNight - 33) * 100) / 33 - 1e-9)
}
for (const m of MACHINES) {
  if (m.id !== 'cryptographic-desequencer') continue
  for (const k of KEYCARDS)
    for (const n of [3, 2, 1]) {
      const need = desequencerNeed(k.work, n)
      if (need) m.targets.push({ label: `${k.name} card in ${n} night${n > 1 ? 's' : ''}`, stat: 'p', need })
    }
}

export const ACHIEVEMENT = { label: '"Cranked to Eleven": 250 Quality in one machine', need: 250 }

export const BAY = {
  text: 'A standard bay is 7 × 5. A new machine has 26 cells (corners and a cross in the middle blocked); the first expansion kit opens 31, the second all 35. Each kit adds 100 to the machine\'s value.',
  evaporator: 'The Evaporator has a 4 × 4 bay. allthings.how says it takes no expansion kits.',
  sources: ['gamesgg', 'allthings', 'psWiki'] as SourceKey[],
}

// Footprints a module can have. Guides say shapes vary but draw none, so the player picks the one they see in game.
export const FOOTPRINTS: { id: string; name: string; cells: [number, number][] }[] = [
  { id: '2', name: '2 in a line', cells: [[0, 0], [1, 0]] },
  { id: '3', name: '3 in a line', cells: [[0, 0], [1, 0], [2, 0]] },
  { id: '3l', name: '3, corner', cells: [[0, 0], [1, 0], [0, 1]] },
  { id: '4l', name: '4, L', cells: [[0, 0], [1, 0], [2, 0], [2, 1]] }, // as the game stores it; modules can also turn and flip
  { id: '4j', name: '4, L flipped', cells: [[0, 0], [1, 0], [2, 0], [0, 1]] },
  { id: '4t', name: '4, T', cells: [[0, 0], [1, 0], [2, 0], [1, 1]] },
  { id: '4s', name: '4, S', cells: [[1, 0], [2, 0], [0, 1], [1, 1]] },
  { id: '4', name: '4 in a line', cells: [[0, 0], [1, 0], [2, 0], [3, 0]] },
  { id: '2x2', name: '2 × 2 square', cells: [[0, 0], [1, 0], [0, 1], [1, 1]] },
  { id: '5p', name: '5, 2 × 2 plus one', cells: [[0, 0], [1, 0], [0, 1], [1, 1], [1, 2]] },
  { id: '5u', name: '5, C', cells: [[0, 0], [1, 0], [1, 1], [0, 2], [1, 2]] },
]
export const NODES = [
  { id: 'node-small', name: 'Node (Small)', cells: [[0, 0]] as [number, number][] },
  { id: 'node-medium', name: 'Node (Medium)', cells: [[0, 0], [1, 0]] as [number, number][] },
]
// Cap colours in game: red Performance, gold Quality, green Efficiency, purple glitched (corrupted).
export const TYPE_COLOR = { p: '#ff6b5e', q: '#e6b85c', e: '#7fd65a', glitched: '#b48cff', node: '#a9b6c4' } as const
