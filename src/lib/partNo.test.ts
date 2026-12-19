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

describe('partNo with save numbers', () => {
  it('keeps the save number wherever the part sits, and numbers hand-added parts after it', () => {
    const a = { name: 'Fridge', x: 5, y: 0, no: 2 }, b = { name: 'Fridge', x: 0, y: 0, no: 1 }, c = { name: 'Fridge', x: 0, y: 9 }
    expect([a, b, c].map((it) => partNo([a, b, c], it))).toEqual(['\u00a02', '\u00a01', '\u00a03'])
    expect(partNo([a], a)).toBe('\u00a02') // still "Fridge 2" when shown alone
  })
})
