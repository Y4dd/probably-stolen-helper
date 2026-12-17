import { describe, expect, it } from 'vitest'
import { bayMask, bestLayout, evaluate, orientations, type Piece } from './layout'

const piece = (kind: string, cells: [number, number][], extra: Partial<Piece> = {}): Piece => ({ id: Math.random(), kind, cells, count: 1, shape: 'normal', traits: [], ...extra })
const open = (m: boolean[][]) => m.flat().filter(Boolean).length

describe('bay', () => {
  it('opens 26, 31 then 35 cells; the Evaporator has 16', () => {
    expect([1, 2, 3].map((s) => open(bayMask(s as 1 | 2 | 3)))).toEqual([26, 31, 35])
    expect(open(bayMask(1, true))).toBe(16)
  })
  it('lists distinct rotations', () => {
    expect(orientations([[0, 0], [1, 0]])).toHaveLength(2)
    expect(orientations([[0, 0], [0, 1], [0, 2], [1, 2]])).toHaveLength(8) // L with mirrors
    expect(orientations([[0, 0], [1, 0], [0, 1], [1, 1]])).toHaveLength(1)
  })
})

describe('adjacency bonuses', () => {
  it('gives a receiver 10% per touching node, corners do not count', () => {
    const r = piece('refinement', [[0, 0]], { traits: ['receiver'] })
    const n = piece('node', [[0, 0]])
    const touching = evaluate([
      { piece: r, copy: 0, cells: [[2, 2]] },
      { piece: n, copy: 0, cells: [[3, 2]] },
      { piece: n, copy: 1, cells: [[2, 1]] },
      { piece: n, copy: 2, cells: [[3, 3]] }, // diagonal
    ])
    expect(touching.total.q).toBe(30)
  })
  it('counts top and side mounts only on the top and left edges', () => {
    const t = piece('performance', [[0, 0]], { traits: ['top-mount'] })
    expect(evaluate([{ piece: t, copy: 0, cells: [[3, 0]] }]).total.p).toBe(19)
    expect(evaluate([{ piece: t, copy: 0, cells: [[3, 4]] }]).total.p).toBe(16)
    const s = piece('performance', [[0, 0]], { traits: ['side-mount'] })
    expect(evaluate([{ piece: s, copy: 0, cells: [[6, 2]] }]).total.p).toBe(16)
  })
  it('lets a support node take 20% of touching modules', () => {
    const q = piece('refinement', [[0, 0]])
    const sn = piece('node', [[0, 0]], { traits: ['support-node'] })
    const r = evaluate([
      { piece: q, copy: 0, cells: [[1, 1]] },
      { piece: q, copy: 1, cells: [[3, 1]] },
      { piece: sn, copy: 0, cells: [[2, 1]] },
    ])
    expect(r.each[2]).toEqual({ p: -3, e: -6, q: 10 })
  })
})

describe('layout search', () => {
  it('puts receivers next to nodes and leaves out modules that only hurt the goal', () => {
    const pieces = [
      piece('refinement', [[0, 0], [1, 0]], { traits: ['receiver'] }),
      piece('node', [[0, 0], [1, 0]], { count: 2 }),
      piece('overclock', [[0, 0], [1, 0]]),
    ]
    const l = bestLayout(pieces, bayMask(3), 'q')
    expect(l.total.q).toBe(30)
    expect(l.left.map((x) => x.piece.kind)).toEqual(['overclock'])
  })
  it('chooses the best modules when not everything fits', () => {
    const big = (kind: string, count: number) => piece(kind, [[0, 0], [1, 0], [0, 1], [1, 1]], { count })
    const l = bestLayout([big('quality', 4), big('refinement', 4)], bayMask(1, true), 'q')
    expect(l.placed.every((p) => p.piece.kind === 'refinement')).toBe(true)
    expect(l.total.q).toBe(100)
  })
})
