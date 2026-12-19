import { describe, expect, it } from 'vitest'
import { results } from './results'
import type { BayItem } from './model'

const item = (uid: string, kind: BayItem['kind'], x: number, y: number, w = 1, h = 1): BayItem =>
  ({ uid, catalogId: uid, name: uid, w, h, x, y, rot: 0, kind })

describe('results', () => {
  it('lists charged items by kJ, uncharged targets and idle PowerBlocs', () => {
    const r = results({ items: [
      item('b1', 'bloc', 0, 0, 2, 2),
      item('b2', 'bloc', 3, 0, 2, 2),
      item('mid', 'target', 2, 0, 1, 2), // touches both blocs
      item('low', 'target', 0, 2), // touches b1 only
      item('far', 'target', 8, 8),
      item('idle', 'bloc', 8, 0),
    ] })
    expect(r.kj).toBe(6)
    expect(r.charged.map((c) => [c.item.uid, c.kj])).toEqual([['mid', 4], ['low', 2]])
    expect(r.uncharged.map((i) => i.uid)).toEqual(['far'])
    expect(r.idleBlocs.map((i) => i.uid)).toEqual(['idle'])
  })
  it('handles an empty bay', () => {
    expect(results({ items: [] })).toEqual({ kj: 0, charged: [], uncharged: [], idleBlocs: [], full: [] })
  })
  it('points a full loose cell at the machine that runs out soonest, else one under half charge', () => {
    const at = (uid: string, x: number, now: number, need?: number): BayItem => ({ ...item(uid, 'target', x, 3), charge: { now, max: 100 }, ...(need ? { need } : {}) })
    const items = [item('b', 'bloc', 0, 0, 2, 2), at('fed', 0, 50, 2), at('slow', 5, 90, 10), at('fast', 7, 30, 10), at('far', 13, 100, 1), at('cell', 9, 100), at('half', 11, 60)]
    items[1].y = 2 // under the bloc: gets 2, draws 2, never drains
    const r = results({ items })
    expect(r.full.map((f) => [f.item.uid, f.into?.uid, f.nights])).toEqual([['cell', 'fast', 3]])
    // nothing drains: the machine under half charge, with no countdown
    const fedAt = (now: number) => ({ ...items[1], charge: { now, max: 100 } })
    expect(results({ items: [items[0], fedAt(20), at('cell', 9, 100)] }).full.map((f) => [f.into?.uid, f.nights])).toEqual([['fed', null]])
    // nothing drains and nothing is low: sell it or keep it
    expect(results({ items: [items[0], fedAt(50), at('cell', 9, 100)] }).full[0].into).toBeNull()
    // one its PowerBlocs refill (gets 2, draws 1) needs no fresh cell, however low
    expect(results({ items: [items[0], { ...fedAt(20), need: 1 }, at('cell', 9, 100)] }).full[0].into).toBeNull()
    // a machine that drains slowly (100 nights left) isn't running low
    expect(results({ items: [items[0], at('far', 13, 100, 1), at('cell', 9, 100)] }).full[0].into).toBeNull()
  })
})

it('points a full loose cell at a hungrier machine in another bay, naming that bay', () => {
  const cell = { ...item('c', 'target', 0, 0, 1, 2), charge: { now: 12, max: 12 } }
  const here = { ...item('m', 'target', 4, 0, 2, 2), need: 4, charge: { now: 40, max: 48 } }
  const there = { ...item('t', 'target', 0, 0, 2, 2), need: 6, charge: { now: 6, max: 48 } }
  const r = results({ items: [cell, here], psu: false }, [{ items: [there], psu: false, name: 'Back bay' }])
  expect(r.full[0]).toMatchObject({ into: there, nights: 1, bay: 'Back bay' })
})
