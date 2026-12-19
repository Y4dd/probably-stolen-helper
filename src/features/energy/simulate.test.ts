import { describe, expect, it } from 'vitest'
import type { Machine } from './projection'
import { generatorText, severity, simulate, status, statusText, verdict, worstFirst } from './simulate'
import { applyBay, bayDraw, bayTargets, converterCosts, occupied, readBay, type BayItemLike } from './bay'

const m = (id: string, over: Partial<Machine> = {}): Machine =>
  ({ id, name: id, capacity: 100, charge: 50, draw: 4, received: 0, ...over })

describe('status', () => {
  it('labels each case', () => {
    expect(statusText(status(m('a', { charge: 3, draw: 4 })))).toBe('Runs dry tonight')
    expect(statusText(status(m('a', { charge: 0, draw: 4 })))).toBe('Runs dry tonight')
    expect(statusText(status(m('a', { charge: 20, draw: 4 })))).toBe('Runs dry in 5 nights')
    expect(statusText(status(m('a', { charge: 100, draw: 4 })))).toBe('OK (25 nights)')
    expect(statusText(status(m('a', { draw: 4, received: 4 })))).toBe('Self-sustaining')
  })
  it('orders worst first, self-sustaining last', () => {
    const ms = [
      m('self', { draw: 2, received: 4 }),
      m('ok', { charge: 100, draw: 4 }),
      m('tonight', { charge: 2, draw: 4 }),
      m('soon', { charge: 12, draw: 4 }),
      m('soonBigger', { charge: 12, draw: 6, received: 2 }), // also 3 nights, same net: keeps input order
    ]
    expect(worstFirst(ms).map((x) => x.id)).toEqual(['tonight', 'soon', 'soonBigger', 'ok', 'self'])
  })
})

describe('simulate', () => {
  it('steps several nights with capping and reports when each runs dry', () => {
    const ms = [
      m('a', { charge: 10, draw: 4 }), // 6, 2, 0 (dry night 3), 0
      m('b', { charge: 98, draw: 1, received: 2 }), // 99, 100, 100, 100 (capped)
      m('c', { charge: 0, draw: 4 }), // already empty: never reported as newly dry
    ]
    const n = simulate(ms, 100, 18, 4)
    expect(n.map((x) => x.charges.a)).toEqual([6, 2, 0, 0])
    expect(n.map((x) => x.charges.b)).toEqual([99, 100, 100, 100])
    expect(n.map((x) => x.dry)).toEqual([[], [], ['a'], []])
    expect(n.map((x) => x.integrity)).toEqual([82, 64, 46, 28])
  })
  it('floors generator integrity at 0', () => {
    expect(simulate([], 20, 18, 3).map((x) => x.integrity)).toEqual([2, 0, 0])
  })
  it('generator text', () => {
    expect(generatorText(100, 18, 25)).toBe('in 5 nights')
    expect(generatorText(30, 18, 25)).toBe('tonight')
    expect(generatorText(20, 18, 25)).toBe('already')
    expect(generatorText(50, 0, 25)).toBe('never')
  })
})

const item = (over: Partial<BayItemLike>): BayItemLike =>
  ({ uid: 'u', name: 'x', w: 1, h: 1, x: 0, y: 0, rot: 0, kind: 'other', ...over })

describe('bay kJ', () => {
  it('rotates footprints and masks', () => {
    expect(occupied(item({ w: 2, h: 1, x: 3, y: 3, rot: 1 }))).toEqual([[3, 3], [3, 4]])
    // L: cells (0,0),(0,1),(1,1) in a 2x2; one clockwise turn -> (1,0),(0,0),(0,1)
    expect(occupied(item({ w: 2, h: 2, cells: [[0, 0], [0, 1], [1, 1]], rot: 1 }))).toEqual([[1, 0], [0, 0], [0, 1]])
  })
  it('counts each edge-adjacent bloc once, ignores diagonals', () => {
    const items = [
      item({ uid: 't', name: 'Hydroponic System', kind: 'target', w: 2, h: 2, x: 2, y: 2 }),
      item({ uid: 'b1', kind: 'bloc', w: 2, h: 2, x: 0, y: 2 }), // left side, touches on 2 cells
      item({ uid: 'b2', kind: 'bloc', w: 2, h: 2, x: 2, y: 4 }), // below
      item({ uid: 'b3', kind: 'bloc', w: 2, h: 2, x: 4, y: 0 }), // diagonal only
    ]
    expect(bayTargets(items)).toEqual([{ name: 'Hydroponic System', kj: 4 }])
  })
  it('reads the stored layout defensively', () => {
    const t = item({ kind: 'target' })
    expect(readBay(JSON.stringify({ bays: [{ name: 'A', w: 5, h: 5, items: [t] }], active: 0 }))).toMatchObject([t])
    expect(readBay(null)).toBeNull()
    expect(readBay('not json')).toBeNull()
    expect(readBay(JSON.stringify({ bays: [] }))).toBeNull()
  })
  it('matches by name, adds unmatched machines with preset or unknown draw, skips non-consumers', () => {
    const out = applyBay(
      [m('1', { name: 'Fridge' }), m('2', { name: 'Furnace', received: 9 })],
      [
        { name: 'fridge', kj: 4 },
        { name: 'Energy Cell', kj: 2, catalogId: 'energy-cell' },
        { name: 'Evaporator', kj: 2, catalogId: 'evaporator' },
        { name: 'Grow tube', kj: 6, catalogId: 'my-grow-tube' },
      ],
      100,
    )
    expect(out.map((x) => [x.name, x.received, x.draw])).toEqual([
      ['Fridge', 4, 4], ['Furnace', 9, 4], ['Evaporator', 2, 6], ['Grow tube', 6, null],
    ])
  })
})

describe('applyBay repairs rows from the old fill', () => {
  it('replaces draw 0 with the preset or unknown, and drops 0-draw cell rows', () => {
    const out = applyBay(
      [m('1', { name: 'Evaporator', draw: 0 }), m('2', { name: 'Filter', draw: 0 }), m('3', { name: 'Energy Cell', draw: 0 })],
      [{ name: 'Evaporator', kj: 2 }, { name: 'Filter', kj: 4, catalogId: 'my-filter' }],
      100,
    )
    expect(out.map((x) => [x.name, x.draw])).toEqual([['Evaporator', 6], ['Filter', null]])
  })
})

describe('bayDraw', () => {
  it('handles the save importer shape (game identifier as catalogId, display name)', () => {
    expect(bayDraw({ catalogId: 'powerblock', name: 'PowerBloc', kind: 'bloc' })).toBe('skip')
    expect(bayDraw({ catalogId: 'energy_cell_item', name: 'Energy Cell Item', kind: 'target' })).toBe('skip')
    expect(bayDraw({ catalogId: 'hydroponics_system', name: 'Hydroponic System', kind: 'target' })).toBe(8)
    expect(bayDraw({ catalogId: 'some_new_machine', name: 'Some New Machine', kind: 'target' })).toBeNull()
  })
  it('uses preset draws by catalog id or name', () => {
    expect(bayDraw({ catalogId: 'desequencer', name: 'whatever' })).toBe(10) // reference name -> preset
    expect(bayDraw({ name: 'hydroponic system' })).toBe(8)
    expect(bayDraw({ catalogId: 'deconstructor', name: 'Deconstructor' })).toBe(12) // Salvage category but has a draw
  })
  it('skips things that use no power', () => {
    expect(bayDraw({ name: 'PowerBloc', kind: 'bloc' })).toBe('skip')
    expect(bayDraw({ catalogId: 'energy-cell', name: 'Energy Cell' })).toBe('skip')
    expect(bayDraw({ name: 'Energy Cell (Mk. II)' })).toBe('skip')
    expect(bayDraw({ catalogId: 'my-seed', name: 'Seed pack' })).toBe('skip')
    expect(bayDraw({ catalogId: 'recharger', name: 'Recharger' })).toBe('skip') // Power category
    expect(bayDraw({ catalogId: 'blender', name: 'Blender' })).toBe('skip') // sourced "None"
  })
  it('returns null (unknown) for machines without a fixed draw', () => {
    expect(bayDraw({ catalogId: 'my-filter', name: 'Filter' })).toBeNull()
    expect(bayDraw({ catalogId: 'bottle-printer', name: 'Bottle Printer' })).toBeNull() // varies by bottle
    expect(bayDraw({ catalogId: 'cleaner-robot', name: 'Cleaner Robot' })).toBeNull() // "None" but unverified
  })
})

describe('unknown draw', () => {
  it('never reads as self-sustaining', () => {
    const s = status(m('a', { draw: null, received: 6 }))
    expect(s).toEqual({ kind: 'unknown' })
    expect(statusText(s)).toBe('Needs draw')
    expect(severity(s)).toBe('unknown')
    expect(severity(status(m('b', { draw: 2, received: 4 })))).toBe('ok')
  })
  it('sorts after soon, before ok', () => {
    const ms = [m('ok', { charge: 100, draw: 4 }), m('unk', { draw: null }), m('soon', { charge: 12, draw: 4 })]
    expect(worstFirst(ms).map((x) => x.id)).toEqual(['soon', 'unk', 'ok'])
  })
})

describe('verdict', () => {
  it('leads with the worst case', () => {
    expect(verdict([])).toBeNull()
    const ok = [m('a', { charge: 100 }), m('b', { draw: 1, received: 2 })]
    expect(verdict(ok)).toEqual({ severity: 'ok', text: 'All 2 machines make it through tonight' })
    expect(verdict([m('Fridge', { charge: 100 })])?.text).toBe('Fridge makes it through tonight')
    expect(verdict([...ok, m('Evaporator', { charge: 8, draw: 4 })])).toEqual({ severity: 'soon', text: 'Evaporator runs dry in 2 nights' })
    expect(verdict([...ok, m('Evaporator', { charge: 2 }), m('Fridge', { charge: 1 })]))
      .toEqual({ severity: 'tonight', text: 'Evaporator and 1 more run dry tonight' })
  })
  it('flags unknown draws instead of an all-clear', () => {
    expect(verdict([m('a', { charge: 100 }), m('b', { draw: null })]))
      .toEqual({ severity: 'unknown', text: "Can't tell yet: 1 machine has no draw set" })
    expect(verdict([m('Evaporator', { charge: 2 }), m('b', { draw: null }), m('c', { draw: null })])?.text)
      .toBe('Evaporator runs dry tonight; 2 machines have no draw set')
  })
})

describe('applyBay uses the Machine Bay draw', () => {
  it("takes the bay's own draw over the preset, so both tabs agree", () => {
    expect(bayDraw({ name: 'Water Purifier', need: 10 })).toBe(10)
    const out = applyBay([{ id: '1', name: 'Water Purifier', capacity: 40, charge: 20, draw: 4, received: 0 }], [{ name: 'Water Purifier', kj: 4, need: 10 }], 40)
    expect(out[0]).toMatchObject({ draw: 10, received: 4 })
  })
})

describe('applyBay takes the battery from the save', () => {
  it("uses the save's charge and size, for new rows and matched ones", () => {
    const out = applyBay(
      [m('1', { name: 'Furnace', charge: 100, capacity: 100 })],
      [{ name: 'Furnace', kj: 8, charge: { now: 42, max: 250 } }, { name: 'Evaporator', kj: 2, catalogId: 'evaporator', charge: { now: 7, max: 100 } }, { name: 'Fridge', kj: 2 }],
      100,
    )
    expect(out.map((x) => [x.name, x.charge, x.capacity, !!x.measured])).toEqual([['Furnace', 42, 250, true], ['Evaporator', 7, 100, true], ['Fridge', 100, 100, false]])
  })
  it('passes the charge through bayTargets', () => {
    const items: BayItemLike[] = [{ uid: 'a', name: 'Furnace', w: 3, h: 3, x: 0, y: 0, rot: 0, kind: 'target', charge: { now: 5, max: 100 } }]
    expect(bayTargets(items)[0].charge).toEqual({ now: 5, max: 100 })
  })
})

describe('converterCosts', () => {
  it('lists converter machines in bays and on the floor with credits a night', () => {
    const raw = JSON.stringify({ active: 0, bays: [{ name: 'B', w: 6, h: 8, items: [{ uid: 'p', catalogId: 'printer', name: '3D Printer', w: 3, h: 3, x: 0, y: 0, rot: 0, kind: 'other', converter: { draw: 22, rate: 1.5 } }] }],
      floor: [{ uid: 'm', catalogId: 'mirage', name: 'Mirage Projector', w: 3, h: 3, x: 0, y: 0, rot: 0, kind: 'other', converter: { draw: 16, rate: 1 } }] })
    expect(converterCosts(raw)).toEqual([{ name: '3D Printer', draw: 22, credits: 33, floor: false }, { name: 'Mirage Projector', draw: 16, credits: 16, floor: true }])
    expect(converterCosts(null)).toEqual([])
  })
  it('counts the vending fountain\'s converter too', () => {
    const raw = JSON.stringify({ active: 0, bays: [{ name: 'B', w: 6, h: 8, items: [] }],
      fixed: [{ uid: 'f', catalogId: 'vending_fountain', name: 'Vending Fountain', w: 4, h: 7, x: 0, y: 0, rot: 0, kind: 'other', converter: { draw: 4, rate: 0.9 } }] })
    expect(converterCosts(raw)).toEqual([{ name: 'Vending Fountain', draw: 4, credits: 4, floor: false }])
  })
})
