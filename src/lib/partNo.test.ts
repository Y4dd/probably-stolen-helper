import { describe, expect, it } from 'vitest'
import { partNo } from './partNo'

describe('partNo', () => {
  const a = { name: 'Water Purifier', x: 5, y: 0 }
  const b = { name: 'Water Purifier', x: 0, y: 3 }
  const c = { name: 'Water Purifier', x: 0, y: 0 }
  const d = { name: 'Evaporator', x: 2, y: 2 }
  const items = [a, b, c, d]
  it('numbers repeats in reading order', () => {
    expect([c, a, b].map((it) => partNo(items, it))).toEqual(['\u00a01', '\u00a02', '\u00a03'])
  })
  it('leaves a name used once alone', () => {
    expect(partNo(items, d)).toBe('')
  })
})
