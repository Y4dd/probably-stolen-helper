import { describe, expect, it } from 'vitest'
import { ago, byUrgency, headline, summarize } from './summary'
import { REACTOR } from '../energy/data'
import { SEED_RECIPES } from '../chemicals/recipes'
import { defaultStore } from '../bay/model'

const from = (o: Record<string, unknown>) => (k: string) => (k in o ? (typeof o[k] === 'string' ? (o[k] as string) : JSON.stringify(o[k])) : null)

describe('summarize', () => {
  it('gives empty states when nothing is stored', () => {
    expect(summarize(from({}))).toEqual({ save: null, buy: null, bay: null, battery: null, risk: null, draw: null, power: null, generator: null, inventory: null })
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
    expect(summarize(from({ 'bay:layout': defaultStore() })).bay).toMatchObject({ kj: 44, example: true })
  })
  it('picks the riskiest battery and generator nights', () => {
    const t = summarize(from({
      'energy:machines': [
        { id: '1', name: 'Fine', capacity: 10, charge: 10, draw: 1, received: 1 },
        { id: '2', name: 'Dying', capacity: 10, charge: 1, draw: 2, received: 0 },
      ],
      'energy:reactor': { integrity: 30, baseLoss: 5, upgrades: 0 },
    }))
    expect(t.battery).toMatchObject({ name: 'Dying', text: 'Runs dry tonight', urgent: true, nights: null })
    expect(t.generator).toEqual({ storePower: 'tonight', explodes: 'in 6 nights', tonight: true })
    expect(t.risk).toEqual({ atRisk: 1, machines: 2, runner: { name: 'Fine', text: 'Self-sustaining' } })
    expect(t.draw).toBe(3)
  })
  it('does not give an all-clear for a machine with no draw set', () => {
    const t = summarize(from({ 'energy:machines': [
      { id: '1', name: 'Fine', capacity: 10, charge: 10, draw: 1, received: 1 },
      { id: '2', name: 'Unknown', capacity: 10, charge: 10, draw: null, received: 0 },
    ] }))
    expect(t.battery).toMatchObject({ name: 'Unknown', kind: 'unknown' })
    expect(t.draw).toBe(1)
  })
  it('ignores the untouched default generator Energy stores on first open', () => {
    const r = { integrity: REACTOR.startIntegrity.value, baseLoss: REACTOR.baseLossPerNight.value, upgrades: 0 }
    expect(summarize(from({ 'energy:reactor': r })).generator).toBeNull()
  })
  it('counts inventory', () => {
    const t = summarize(from({ 'inventory:items': [{ name: 'a', quantity: 2, unitValue: 5 }, { name: 'b', quantity: 1, unitValue: 0 }] }))
    expect(t.inventory).toEqual({ lines: 2, count: 3, value: 10 })
  })
})

describe('headline', () => {
  it('asks for a save when nothing is set', () => {
    expect(headline(summarize(from({})))).toEqual({ title: 'Nothing planned yet. Load your save to start.', tone: 'info', next: null, stickers: [] })
  })
  it('leads with what runs dry tonight, worst sticker first', () => {
    const h = headline(summarize(from({
      'energy:machines': [{ id: '2', name: 'Evaporator', capacity: 10, charge: 1, draw: 2, received: 0 }],
      'chemicals:list': [{ recipeId: SEED_RECIPES[0].id, count: 1 }],
    })))
    expect(h).toMatchObject({ title: 'Evaporator runs dry tonight', tone: 'danger', next: { href: '#energy' } })
    expect(h.stickers[0]).toEqual({ text: 'Runs dry tonight', tone: 'danger', filled: true })
    expect(h.stickers.some((s) => s.text.startsWith('Buy '))).toBe(true)
  })
  it('does not call the example bay an all-clear', () => {
    const h = headline(summarize(from({ 'bay:layout': defaultStore() })))
    expect(h.title).toBe('Nothing planned yet. Load your save to start.')
    expect(h.stickers.map((s) => s.text)).toEqual(['Power not checked', 'Example bay'])
  })
  it('warns when the bay leaves machines short and Energy has no machines', () => {
    const one = (uid: string, kind: string, x: number, need?: number) => ({ uid, catalogId: uid, name: uid, w: 1, h: 1, x, y: 0, rot: 0, kind, ...(need ? { need } : {}) })
    const bay = { bays: [{ name: 'Mine', w: 3, h: 1, items: [one('bloc', 'bloc', 0), one('m', 'target', 1, 10)] }], active: 0 }
    const h = headline(summarize(from({ 'bay:layout': bay })))
    expect(h).toMatchObject({ tone: 'warn', next: { href: '#bay' } })
    expect(h.title).toContain('8 kJ')
    expect(h.stickers.map((x) => x.text)).toContain('8 kJ short')
  })
  it('points to the shopping list when only buying is left', () => {
    const h = headline(summarize(from({ 'chemicals:list': [{ recipeId: SEED_RECIPES[0].id, count: 1 }] })))
    expect(h).toMatchObject({ tone: 'warn', next: { href: '#chemicals' } })
  })
  it('treats a generator already below the store threshold as urgent', () => {
    const t = summarize(from({
      'energy:machines': [{ id: '1', name: 'Fine', capacity: 10, charge: 10, draw: 1, received: 1 }],
      'energy:reactor': { integrity: 20, baseLoss: 5, upgrades: 0 },
    }))
    expect(t.generator).toMatchObject({ storePower: 'already', tonight: true })
    expect(headline(t)).toMatchObject({ title: 'The generator is too weak to power the store', tone: 'danger' })
  })
  it('is green with no next step when every machine makes it', () => {
    const t = summarize(from({ 'energy:machines': [{ id: '1', name: 'Fine', capacity: 100, charge: 50, draw: 5, received: 1 }] }))
    expect(t.battery).toMatchObject({ kind: 'ok', nights: 13 })
    expect(headline(t)).toMatchObject({ title: 'Fine makes it through tonight', tone: 'ok', next: null })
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

describe('byUrgency', () => {
  it('puts danger, then warn, then the rest, empty cards last, power before shopping on ties', () => {
    const c = (key: string, tone: 'danger' | 'warn' | 'ok' | 'info', empty = false) => ({ key, tone, empty })
    const out = byUrgency([c('buy', 'warn'), c('bay', 'info', true), c('power', 'warn'), c('inv', 'ok'), c('x', 'danger')])
    expect(out.map((x) => x.key)).toEqual(['x', 'power', 'buy', 'inv', 'bay'])
  })
})
