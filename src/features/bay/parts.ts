import { CATALOG } from './model'
import { paletteGroups } from './palette'

// One colour per part type, so the same machine looks the same on the grid, in the tray and in the results.
// Every colour keeps 12px label text (#e6e8ea) at 4.5:1 or better. Pure green is left out: green means "charged".
export const PART_HUES = [
  '#2c5f86', // blue
  '#5e6420', // olive
  '#7a3550', // rose
  '#5b3a78', // plum
  '#3b4a85', // indigo
  '#7d3b2a', // rust
  '#1f6578', // cyan
  '#6e3a6e', // magenta
  '#5f4a36', // brown
  '#4a5560', // slate
  '#7a4a1e', // amber
  '#2f5a4a', // pine
]

const FIXED: Record<string, string> = {
  powerbloc: '#2f6a66', // teal, the bloc's glass
  'energy-cell': '#7a5418', // battery orange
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
