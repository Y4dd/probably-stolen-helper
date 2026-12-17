import { CATALOG } from './model'
import { paletteGroups } from './palette'

// One colour per part type, so the same machine looks the same on the grid, in the tray and in the results.
// Bright fills with dark labels (#13161a), 4.5:1 or better, like lit machine glass. Pure green is left out: green means "charged".
export const PART_HUES = [
  '#62a8ff', // blue
  '#d9c84a', // mustard
  '#ff7eb6', // pink
  '#b49cff', // lavender
  '#8f9bff', // periwinkle
  '#ff8a65', // coral
  '#7fd0ff', // sky
  '#e58fe0', // orchid
  '#e0a77a', // tan
  '#a9b6c4', // steel
  '#ffc75a', // amber
  '#f5a3a3', // salmon
]

const FIXED: Record<string, string> = {
  powerbloc: '#4fd8c8', // teal, the bloc's glass
  'energy-cell': '#ffad4a', // battery orange
  'my-filter': PART_HUES[0],
  'my-grow-tube': PART_HUES[1],
  'my-pink-unit': PART_HUES[2],
  'my-grey-unit': PART_HUES[9],
  'my-spare': PART_HUES[3],
  'my-device': PART_HUES[4],
  'my-floppy': PART_HUES[6],
  'my-seed': PART_HUES[8],
  'my-green-cap': PART_HUES[11],
  custom: PART_HUES[9],
}

// machines take hues in tray order, so neighbours in the tray (and usually in a group) differ
const MACHINES = paletteGroups(CATALOG).groups.flatMap((g) => g.items).filter((c) => c.group === 'machines').map((c) => c.catalogId)

export function partColor(catalogId: string): string {
  if (FIXED[catalogId]) return FIXED[catalogId]
  const i = MACHINES.indexOf(catalogId)
  if (i >= 0) return PART_HUES[i % PART_HUES.length]
  let h = 0
  for (const ch of catalogId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return PART_HUES[h % PART_HUES.length]
}
