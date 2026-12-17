import { describe, expect, it } from 'vitest'
import {
  chargeAfter, nightsUntilEmpty, nightsUntilFull, nightsUntilIntegrity,
  reactorLoss, reactorOutput, STORE_POWER_THRESHOLD, EXPLODE_THRESHOLD, type Machine,
} from './projection'

const m = (over: Partial<Machine>): Machine =>
  ({ id: 'x', name: 'x', capacity: 100, charge: 50, draw: 4, received: 0, ...over })

describe('battery projection', () => {
  it('caps charge at capacity', () => {
    expect(chargeAfter(m({ charge: 98, draw: 2, received: 4 }), 5)).toBe(100)
    expect(chargeAfter(m({ charge: 150, draw: 0, received: 0 }), 1)).toBe(100)
  })
  it('floors charge at 0', () => {
    expect(chargeAfter(m({ charge: 5, draw: 4 }), 3)).toBe(0)
  })
  it('never empties when received >= draw', () => {
    expect(nightsUntilEmpty(m({ draw: 4, received: 4 }))).toBeNull()
    expect(nightsUntilEmpty(m({ draw: 2, received: 4 }))).toBeNull()
  })
  it('counts nights until empty, rounding up', () => {
    expect(nightsUntilEmpty(m({ charge: 10, draw: 6, received: 2 }))).toBe(3)
    expect(nightsUntilEmpty(m({ charge: 8, draw: 4 }))).toBe(2)
    expect(nightsUntilEmpty(m({ charge: 0, draw: 4 }))).toBe(0)
  })
  it('uses capped charge for nights until empty', () => {
    expect(nightsUntilEmpty(m({ charge: 500, capacity: 100, draw: 10 }))).toBe(10)
  })
  it('counts nights until full', () => {
    expect(nightsUntilFull(m({ charge: 90, draw: 0, received: 4 }))).toBe(3)
    expect(nightsUntilFull(m({ charge: 100 }))).toBe(0)
    expect(nightsUntilFull(m({ draw: 4, received: 4 }))).toBeNull()
  })
})

describe('reactor', () => {
  it('stops powering the store at <= 25 and explodes at 0 (100 integrity, 18/night)', () => {
    // 100 -> 82 -> 64 -> 46 -> 28 -> 10 -> -8
    expect(nightsUntilIntegrity(100, 18, STORE_POWER_THRESHOLD)).toBe(5)
    expect(nightsUntilIntegrity(100, 18, EXPLODE_THRESHOLD)).toBe(6)
  })
  it('exactly hitting the threshold counts', () => {
    expect(nightsUntilIntegrity(35, 10, 25)).toBe(1)
    expect(nightsUntilIntegrity(20, 10, 0)).toBe(2)
  })
  it('already at or below threshold is 0', () => {
    expect(nightsUntilIntegrity(25, 18, STORE_POWER_THRESHOLD)).toBe(0)
    expect(nightsUntilIntegrity(0, 18, EXPLODE_THRESHOLD)).toBe(0)
  })
  it('never drops with zero loss', () => {
    expect(nightsUntilIntegrity(50, 0, 25)).toBeNull()
  })
  it('upgrades cut loss and raise output', () => {
    expect(reactorLoss(18, 5)).toBe(13)
    expect(reactorLoss(18, 30)).toBe(0)
    expect([0, 4, 5, 9, 10, 14, 15, 18].map(reactorOutput)).toEqual([1, 1, 2, 2, 3, 3, 4, 4])
  })
})
