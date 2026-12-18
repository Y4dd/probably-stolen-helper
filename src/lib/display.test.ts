import { expect, test } from 'vitest'
import { bayPower, powerSplit } from './bayPower'
import { machineNames } from './machineNames'
import type { BayItem } from '../features/bay/model'

const it_ = (uid: string, kind: BayItem['kind'], x: number, y: number, w: number, h: number, need?: number): BayItem =>
  ({ uid, catalogId: uid, name: uid, w, h, x, y, rot: 0, kind, ...(need ? { need } : {}) })

test('the bay total splits into machines, parts and overflow, and adds back up', () => {
  // one bloc touching a machine that draws 1 (fed 1, 1 over) and a cell (2 to parts)
  const items = [it_('b', 'bloc', 0, 0, 2, 2), it_('m', 'target', 2, 0, 1, 2, 1), it_('c', 'target', 0, 2, 2, 1)]
  const p = bayPower({ items })
  expect(p).toEqual({ kj: 4, fed: 1, need: 1, short: 0, toParts: 2, over: 1 })
  expect(p.fed + p.toParts + p.over).toBe(p.kj)
  expect(powerSplit(p)).toBe('4 kJ a night: 1 to machines, 2 to cells and other parts, 1 past what machines draw')
  // the Commercial Grade PSU doubles every PowerBloc side
  expect(bayPower({ items, psu: true })).toEqual({ kj: 8, fed: 1, need: 1, short: 0, toParts: 4, over: 3 })
})

test('repeated Energy rows take the bay tile number they were filled from', () => {
  // bay item order: WP at the bottom first, then the top one; reading order numbers the top one 1
  const bay = [{ name: 'Water Purifier', x: 0, y: 9, kind: 'target' }, { name: 'Water Purifier', x: 0, y: 0, kind: 'target' }]
  const rows = [{ id: 'a', name: 'Water Purifier' }, { id: 'b', name: 'Water Purifier' }, { id: 'c', name: 'Furnace' }]
  const n = machineNames(rows, bay)
  expect(n.get('a')).toBe('Water Purifier\u00a02')
  expect(n.get('b')).toBe('Water Purifier\u00a01')
  expect(n.get('c')).toBe('Furnace')
  expect(machineNames(rows).get('b')).toBe('Water Purifier\u00a02')
})
