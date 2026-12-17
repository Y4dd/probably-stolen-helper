import { describe, expect, it } from 'vitest'
import type { Machine } from './projection'
import { generatorSeverity, machineColor, nightsFigure, pips, sameMachines } from './meter'
import { partColor } from '../bay/parts'

const m = (over: Partial<Machine> = {}): Machine =>
  ({ id: 'a', name: 'a', capacity: 100, charge: 50, draw: 4, received: 0, ...over })

describe('meter', () => {
  it('lights pips for now and morning', () => {
    expect(pips(m({ charge: 50, draw: 4 }))).toEqual({ now: 5, morning: 5 })
    expect(pips(m({ charge: 5, draw: 8 }))).toEqual({ now: 1, morning: 0 })
    expect(pips(m({ charge: 100, draw: null }))).toEqual({ now: 10, morning: 10 })
    expect(pips(m({ capacity: 0, charge: 0 }))).toEqual({ now: 0, morning: 0 })
    expect(pips(m({ charge: 500 }))).toEqual({ now: 10, morning: 10 })
  })
  it('shows nights left', () => {
    expect(nightsFigure(m({ charge: 20, draw: 4 }))).toBe('5')
    expect(nightsFigure(m({ draw: null }))).toBe('?')
    expect(nightsFigure(m({ charge: 3, draw: 4 }))).toBe('!')
    expect(nightsFigure(m({ draw: 2, received: 4 }))).toBe('∞')
  })
  it('colours the generator', () => {
    expect(generatorSeverity(100, 18, 25)).toBe('soon') // 5 nights
    expect(generatorSeverity(30, 18, 25)).toBe('tonight')
    expect(generatorSeverity(20, 18, 25)).toBe('tonight')
    expect(generatorSeverity(50, 0, 25)).toBe('ok')
    expect(generatorSeverity(250, 18, 25)).toBe('ok')
  })
  it('compares machine lists', () => {
    expect(sameMachines([m()], [m()])).toBe(true)
    expect(sameMachines([m()], [m({ received: 2 })])).toBe(false)
  })
})

describe('machineColor', () => {
  it('uses the Bay colour for the same machine, and a steady colour for unknown names', () => {
    expect(machineColor('Furnace')).toBe(partColor('furnace'))
    expect(machineColor(' grow tube ')).toBe(partColor('my-grow-tube'))
    expect(machineColor('Mystery box')).toBe(machineColor('mystery box'))
  })
})
