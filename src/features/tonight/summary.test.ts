import { describe, expect, it } from 'vitest'
import { ago, summarize } from './summary'
import { SEED_RECIPES } from '../chemicals/recipes'
import { defaultStore } from '../bay/model'

const from = (o: Record<string, unknown>) => (k: string) => (k in o ? (typeof o[k] === 'string' ? (o[k] as string) : JSON.stringify(o[k])) : null)

describe('summarize', () => {
  it('gives empty states when nothing is stored', () => {
    expect(summarize(from({}))).toEqual({ save: null, buy: null, bay: null, battery: null, generator: null, inventory: null })
  })
  it('treats corrupt values as empty', () => {
    const t = summarize(from({ 'chemicals:list': '{x', 'bay:layout': 'nope', 'energy:machines': '[{"name":1}]', 'inventory:items': '{' }))
    expect(t).toMatchObject({ buy: null, bay: null, battery: null, inventory: null })
  })
  it('lists what to buy, biggest shortfall first, minus inventory', () => {
    const r = SEED_RECIPES[0]
    const ing = r.ingredients[0]
    const t = summarize(from({ 'chemicals:list': [{ recipeId: r.id, count: 3 }], 'inventory:items': [{ name: ing.name, quantity: 1 }] }))
    expect(t.buy?.[0]).toMatchObject({ name: ing.name, short: ing.amount * 3 - 1 })
  })
  it('scores the active bay', () => {
    expect(summarize(from({ 'bay:layout': defaultStore() })).bay).toMatchObject({ kj: 42, example: true })
  })
  it('picks the riskiest battery and generator nights', () => {
    const t = summarize(from({
      'energy:machines': [
        { id: '1', name: 'Fine', capacity: 10, charge: 10, draw: 1, received: 1 },
        { id: '2', name: 'Dying', capacity: 10, charge: 1, draw: 2, received: 0 },
      ],
      'energy:reactor': { integrity: 30, baseLoss: 5, upgrades: 0 },
    }))
    expect(t.battery).toMatchObject({ name: 'Dying', text: 'Runs dry tonight', urgent: true })
    expect(t.generator).toEqual({ storePower: 'tonight', explodes: 'in 6 nights' })
  })
  it('does not give an all-clear for a machine with no draw set', () => {
    const t = summarize(from({ 'energy:machines': [
      { id: '1', name: 'Fine', capacity: 10, charge: 10, draw: 1, received: 1 },
      { id: '2', name: 'Unknown', capacity: 10, charge: 10, draw: null, received: 0 },
    ] }))
    expect(t.battery).toMatchObject({ name: 'Unknown', kind: 'unknown' })
  })
  it('counts inventory', () => {
    const t = summarize(from({ 'inventory:items': [{ name: 'a', quantity: 2, unitValue: 5 }, { name: 'b', quantity: 1, unitValue: 0 }] }))
    expect(t.inventory).toEqual({ lines: 2, count: 3, value: 10 })
  })
})

describe('ago', () => {
  it('words the gap', () => {
    expect(ago(0, 30_000)).toBe('just now')
    expect(ago(0, 60_000)).toBe('1 minute ago')
    expect(ago(0, 3 * 3600_000)).toBe('3 hours ago')
    expect(ago(0, 2 * 86400_000)).toBe('2 days ago')
  })
})
