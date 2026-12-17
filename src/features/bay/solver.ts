// Simulated annealing over any bay size and item list (TypeScript port of solver/sa.py, generalized).
// Maximizes distinct (PowerBloc, target) side-adjacent pairs; scoring rules are in model.ts.
// Starts from the current layout, so the result is never worse than what the user has. Every item may rotate.
import { dims, KJ_PER_PAIR, scoreBay, shapeCells, type Bay, type BayItem, type Rot } from './model'

type Placement = { cells: number[]; x: number; y: number; rot: Rot }

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]]

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Every distinct position of an item on a W x H grid over four quarter turns.
function placements(it: BayItem, W: number, H: number): Placement[] {
  const seen = new Map<string, Placement>()
  for (const rot of [0, 1, 2, 3] as Rot[]) {
    const shape = shapeCells({ ...it, rot })
    const d = dims({ ...it, rot })
    for (let y = 0; y <= H - d.h; y++)
      for (let x = 0; x <= W - d.w; x++) {
        const cells = shape.map(([cx, cy]) => x + cx + W * (y + cy)).sort((a, b) => a - b)
        const key = cells.join(',')
        if (!seen.has(key)) seen.set(key, { cells, x, y, rot })
      }
  }
  return [...seen.values()]
}

export const EFFORT = { quick: 1_000_000, normal: 3_000_000, thorough: 10_000_000 } as const

export type AnnealOptions = {
  bay: Bay // must be a valid layout (no overlaps, in bounds)
  seed: number
  iterations: number
  onProgress?: (it: number, bestKj: number, items: BayItem[]) => void
  progressEvery?: number
}

export function anneal(o: AnnealOptions): { kj: number; items: BayItem[] } {
  const { w: W, h: H, items } = o.bay
  const N = items.length
  const kinds = items.map((it) => it.kind)
  const blocs = kinds.flatMap((k, i) => (k === 'bloc' ? [i] : []))
  if (N < 2 || !blocs.length || !kinds.includes('target')) return { kj: scoreBay(o.bay).kj, items }

  const rand = mulberry32(o.seed)
  const randInt = (n: number) => Math.floor(rand() * n)
  const choice = <T,>(a: T[]) => a[randInt(a.length)]
  const PL = items.map((it) => placements(it, W, H))
  const NB = new Map<Placement, number[]>()
  const nbrs = (p: Placement) => {
    let n = NB.get(p)
    if (!n) {
      const own = new Set(p.cells)
      const out = new Set<number>()
      for (const c of p.cells) {
        const x = c % W, y = Math.floor(c / W)
        for (const [dx, dy] of DIRS) {
          const X = x + dx, Y = y + dy
          if (X >= 0 && X < W && Y >= 0 && Y < H && !own.has(X + W * Y)) out.add(X + W * Y)
        }
      }
      NB.set(p, (n = [...out]))
    }
    return n
  }
  const grid = new Int32Array(W * H).fill(-1)
  const put = (p: Placement, v: number) => { for (const c of p.cells) grid[c] = v }
  const free = (p: Placement) => p.cells.every((c) => grid[c] < 0)

  // Initial state = the user's layout.
  const state: Placement[] = items.map((it, i) => {
    const key = shapeCells(it).map(([cx, cy]) => it.x + cx + W * (it.y + cy)).sort((a, b) => a - b).join(',')
    const p = PL[i].find((q) => q.cells.join(',') === key)
    if (!p) throw new Error(`item ${it.name} is outside the bay`)
    put(p, i)
    return p
  })

  const score = () => {
    let tot = 0
    const seen = new Set<number>()
    for (const b of blocs) {
      seen.clear()
      for (const c of nbrs(state[b])) {
        const g = grid[c]
        if (g >= 0 && kinds[g] === 'target') seen.add(g)
      }
      tot += seen.size
    }
    return tot
  }
  const toItems = (st: Placement[]) => items.map((it, i) => ({ ...it, x: st[i].x, y: st[i].y, rot: st[i].rot }))

  let cur = score(), best = cur, bestSt = [...state]
  const T0 = 2.0, T1 = 0.05, every = o.progressEvery ?? 10000
  const accept = (n: number, T: number) => n >= cur || rand() < Math.exp((n - cur) / T)
  for (let it = 0; it < o.iterations; it++) {
    const T = T0 * (T1 / T0) ** (it / o.iterations)
    if (rand() < 0.6) {
      // move one item to a random free placement
      const i = randInt(N)
      put(state[i], -1)
      const p = choice(PL[i])
      if (!free(p)) { put(state[i], i); continue }
      const old = state[i]
      state[i] = p
      put(p, i)
      const n = score()
      if (accept(n, T)) cur = n
      else { put(p, -1); state[i] = old; put(old, i) }
    } else {
      // swap/move: lift two items, re-place them (the second may take the first's old area)
      const i = randInt(N)
      let j = randInt(N - 1)
      if (j >= i) j++
      const olds: [Placement, Placement] = [state[i], state[j]]
      put(state[i], -1)
      put(state[j], -1)
      let ok = true
      const newp = new Map<number, Placement>()
      for (const k of [i, j]) {
        const other = new Set(k === i ? state[j].cells : state[i].cells)
        let cands = rand() < 0.7 ? PL[k].filter((p) => p.cells.some((c) => other.has(c))) : PL[k]
        if (!cands.length) cands = PL[k]
        const p = choice(cands)
        if (!free(p)) { ok = false; break }
        newp.set(k, p)
        put(p, k)
      }
      const restore = () => {
        for (const p of newp.values()) put(p, -1)
        state[i] = olds[0]; state[j] = olds[1]
        put(olds[0], i); put(olds[1], j)
      }
      if (!ok) { restore(); continue }
      state[i] = newp.get(i)!
      state[j] = newp.get(j)!
      const n = score()
      if (accept(n, T)) cur = n
      else restore()
    }
    if (cur > best) { best = cur; bestSt = [...state] }
    if (o.onProgress && (it + 1) % every === 0) o.onProgress(it + 1, best * KJ_PER_PAIR, toItems(bestSt))
  }
  return { kj: best * KJ_PER_PAIR, items: toItems(bestSt) }
}
