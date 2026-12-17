// Bay layout search: given the modules and nodes a player owns, find where to put them for the most of one stat.
// Placement matters through adjacency: Receiver (+10% per touching node), Top/Side Mount (+20% on the top/left edge),
// Support Node (a node gains 20% of touching modules' stats) and Negative Feedback (takes a quarter of neighbours' penalties).
import { MODULES, SHAPES, type Shape, type Stats, type Trait } from './data'

export type Cell = [number, number] // [x, y]
export type Piece = {
  id: number
  kind: string // a module id, or 'node'
  cells: Cell[] // footprint as drawn, any position; normalised before use
  count: number
  shape: Shape // stat strength: normal, small (75%), big (125%)
  traits: Trait[]
}
export type Placed = { piece: Piece; copy: number; cells: Cell[] }
export type Goal = 'p' | 'e' | 'q'

/** Bay grid: true = usable. Standard 7 × 5 opens in three stages; the Evaporator is 4 × 4. */
export function bayMask(stage: 1 | 2 | 3, evaporator = false): boolean[][] {
  if (evaporator) return Array.from({ length: 4 }, () => Array(4).fill(true))
  const W = 7, H = 5
  return Array.from({ length: H }, (_, y) =>
    Array.from({ length: W }, (_, x) => {
      const corner = (x === 0 || x === W - 1) && (y === 0 || y === H - 1)
      // stage 1 also blocks a plus in the middle (shortcut: position inferred from "plus shape in the middle", no page gives coordinates)
      const cross = (x === 3 && y >= 1 && y <= 3) || (y === 2 && x >= 2 && x <= 4)
      return stage === 3 ? true : stage === 2 ? !corner : !corner && !cross
    }),
  )
}

const norm = (cells: Cell[]): Cell[] => {
  const mx = Math.min(...cells.map((c) => c[0])), my = Math.min(...cells.map((c) => c[1]))
  return cells.map(([x, y]) => [x - mx, y - my] as Cell).sort((a, b) => a[1] - b[1] || a[0] - b[0])
}
const key = (cells: Cell[]) => cells.map((c) => c.join(',')).join(';')

/** Every distinct rotation and mirror of a footprint. */
export function orientations(cells: Cell[]): Cell[][] {
  const out = new Map<string, Cell[]>()
  let cur = cells
  for (let r = 0; r < 4; r++) {
    cur = cur.map(([x, y]) => [y, -x] as Cell)
    for (const c of [cur, cur.map(([x, y]) => [-x, y] as Cell)]) {
      const n = norm(c)
      out.set(key(n), n)
    }
  }
  return [...out.values()]
}

const ZERO: Stats = { p: 0, e: 0, q: 0 }
const map = (s: Stats, f: (n: number) => number): Stats => ({ p: f(s.p), e: f(s.e), q: f(s.q) })
const add = (a: Stats, b: Stats): Stats => ({ p: a.p + b.p, e: a.e + b.e, q: a.q + b.q })

/** A module's stats after strength, before traits. Nodes have none. */
export function baseStats(p: Piece): Stats {
  const m = MODULES.find((x) => x.id === p.kind)
  if (!m) return ZERO
  const mult = SHAPES.find((s) => s.id === p.shape)?.mult ?? 1
  return map(m.stats, (n) => Math.trunc(n * mult))
}

const touches = (a: Cell[], b: Cell[]) => a.some(([x, y]) => b.some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1))

/** Stats of each placed piece, with every adjacency bonus, plus the total. */
export function evaluate(placed: Placed[]): { each: Stats[]; total: Stats } {
  const base = placed.map((p) => baseStats(p.piece))
  const each = placed.map((pl, i) => {
    const t = pl.piece.traits
    const b = base[i]
    if (pl.piece.kind === 'node') {
      if (!t.includes('support-node')) return ZERO
      const near = placed.reduce((s, o, j) => (j !== i && o.piece.kind !== 'node' && touches(pl.cells, o.cells) ? add(s, base[j]) : s), ZERO)
      return map(near, (n) => Math.trunc(n * 0.2))
    }
    let mult = 1
    if (t.includes('premium')) mult *= 1.2
    if (t.includes('inferior')) mult *= 0.8
    if (t.includes('overcharged') || t.includes('degrading')) mult *= 2
    let s = map(b, (n) => Math.trunc(n * mult))
    if (t.includes('learning')) s = map(b, (n) => (n > 0 ? n * 2 : 0)) // fully trained
    if (t.includes('negative-feedback')) {
      s = map(s, (n) => (n > 0 ? Math.trunc(n * 1.25) : n))
      const pain = placed.reduce((acc, o, j) => (j !== i && touches(pl.cells, o.cells) ? add(acc, map(base[j], (n) => Math.min(0, n))) : acc), ZERO)
      s = add(s, map(pain, (n) => Math.trunc(n * 0.25)))
    }
    let bonus = 0
    if (t.includes('top-mount') && pl.cells.some((c) => c[1] === 0)) bonus += 0.2
    if (t.includes('side-mount') && pl.cells.some((c) => c[0] === 0)) bonus += 0.2
    if (t.includes('receiver')) bonus += 0.1 * placed.filter((o, j) => j !== i && o.piece.kind === 'node' && touches(pl.cells, o.cells)).length
    return add(s, map(b, (n) => Math.trunc(n * bonus)))
  })
  return { each, total: each.reduce(add, ZERO) }
}

const score = (t: Stats, goal: Goal, weight: Stats) => {
  const others = (['p', 'e', 'q'] as const).filter((k) => k !== goal)
  // the goal first; then Efficiency (power) and the other stats break ties
  return t[goal] * weight[goal] * 1000 + (goal === 'e' ? 0 : t.e * 2) + others.reduce((s, k) => s + t[k] * weight[k], 0)
}

/** Seeded random, so the same inputs give the same layout. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)
}

export type Layout = { placed: Placed[]; left: { piece: Piece; copy: number }[]; total: Stats }

/** Randomised greedy with restarts: each piece goes where it adds the most, skipped if it only hurts. */
export function bestLayout(pieces: Piece[], mask: boolean[][], goal: Goal, weight: Stats = { p: 1, e: 1, q: 1 }, tries = 120): Layout {
  const H = mask.length, W = mask[0].length
  const items = pieces.flatMap((p) => Array.from({ length: Math.max(0, p.count) }, (_, copy) => ({ piece: p, copy, shapes: orientations(p.cells) })))
  const rand = rng(items.length * 7919 + W * 31 + H)
  let best: Layout = { placed: [], left: items.map(({ piece, copy }) => ({ piece, copy })), total: ZERO }
  let bestScore = 0
  for (let t = 0; t < tries; t++) {
    // first try: modules that help the goal most go first; later tries shuffle
    const order = t === 0 ? [...items].sort((a, b) => baseStats(b.piece)[goal] - baseStats(a.piece)[goal]) : [...items].sort(() => rand() - 0.5)
    const used = mask.map((r) => r.map((ok) => !ok))
    const placed: Placed[] = []
    const left: Layout['left'] = []
    let cur = 0
    for (const it of order) {
      let pick: Placed | null = null
      let pickScore = cur
      for (const shape of it.shapes)
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const cells = shape.map(([cx, cy]) => [cx + x, cy + y] as Cell)
            if (cells.some(([cx, cy]) => cx >= W || cy >= H || used[cy][cx])) continue
            const cand = { piece: it.piece, copy: it.copy, cells }
            // tiny bonus for touching walls and other parts: packs tight, so later parts still fit
            const contact = cells.reduce((n, [cx, cy]) => n + [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => used[cy + dy]?.[cx + dx] ?? true).length, 0)
            const s = score(evaluate([...placed, cand]).total, goal, weight) + contact * 1e-3
            // nodes add nothing alone, so let them in at no gain; they can help modules placed later
            const node = it.piece.kind === 'node'
            if (s > pickScore || (s === pickScore && ((node && !pick) || (pick && rand() < 0.3)))) {
              pick = cand
              pickScore = s
            }
          }
      if (pick) {
        placed.push(pick)
        pick.cells.forEach(([x, y]) => (used[y][x] = true))
        cur = score(evaluate(placed).total, goal, weight)
      } else left.push({ piece: it.piece, copy: it.copy })
    }
    const total = evaluate(placed).total
    const s = score(total, goal, weight)
    if (s > bestScore) {
      bestScore = s
      best = { placed, left, total }
    }
  }
  return best
}
