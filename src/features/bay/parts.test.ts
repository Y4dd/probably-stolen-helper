import { describe, expect, it } from 'vitest'
import { PART_HUES, partColor } from './parts'

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
}
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe('partColor', () => {
  it('keeps label text readable on every part colour', () => {
    for (const c of [...PART_HUES, partColor('powerbloc'), partColor('energy-cell')]) expect(ratio(c, '#13161a')).toBeGreaterThanOrEqual(4.5)
  })
  it('is stable per part', () => {
    expect(partColor('furnace')).toBe(partColor('furnace'))
    expect(PART_HUES).toContain(partColor('some-new-machine'))
  })
})
