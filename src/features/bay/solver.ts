// TypeScript port of solver/sa.py: simulated annealing over a Machine Bay grid.
// Score = distinct (PowerBloc, chargeable target) edge-adjacent pairs; each pair is 2 kJ/night.
// Rules: https://gamerblurb.com/guides/probably-stolen-power-bloc-guide (2 kJ per adjacent cell per night,
// side contact only, blocs stack, same container). Item footprints come from the user's own bay screenshot.

export const W = 11
export const H = 14
export const KJ_PER_PAIR = 2

export type Cell = [number, number]
export type Layout = { id: string; cells: Cell[] }[]
type Kind = 'bloc' | 'target' | 'other'

export const TARGETS = new Set(['F1', 'F2', 'T1', 'T2', 'T3', 'GR', 'PK', 'cA', 'cB', 'cC', 'cD'])
const SPARES = new Set(['s1', 's2'])

export function kindOf(id: string, spares: boolean): Kind {
  if (id === '##' || /^P\d$/.test(id)) return 'bloc'
  if (TARGETS.has(id) || (spares && SPARES.has(id))) return 'target'
  return 'other'
}

// Score a layout given as item cell lists (e.g. layouts.json). Returns kJ/night.
export function scoreLayout(layout: Layout, spares = false): number {
  const own = new Map<number, number>()
  layout.forEach((it, i) => it.cells.forEach(([x, y]) => own.set(x + W * y, i)))
  let pairs = 0
  layout.forEach((it, i) => {
    if (kindOf(it.id, spares) !== 'bloc') return
    const seen = new Set<number>()
    for (const [x, y] of it.cells)
      for (const [dx, dy] of DIRS) {
        const X = x + dx, Y = y + dy
        if (X < 0 || X >= W || Y < 0 || Y >= H) continue
        const o = own.get(X + W * Y)
        if (o === undefined || o === i) continue
        if (kindOf(layout[o].id, spares) === 'target') seen.add(o)
      }
    pairs += seen.size
  })
  return pairs * KJ_PER_PAIR
}

const DIRS: Cell[] = [[1, 0], [-1, 0], [0, 1], [0, -1]]

// Seedable PRNG (mulberry32) so runs are reproducible.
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

const rect = (w: number, h: number): Cell[] => {
  const out: Cell[] = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out.push([x, y])
  return out
}
const PINK: Cell[] = [...rect(2, 3), [2, 1], [2, 2]]

// Same items as sa.py: [id, shape, rotatable]. Kind comes from kindOf().
export function buildSpec(rot: boolean): [string, Cell[], boolean][] {
  const spec: [string, Cell[], boolean][] = [
    ['F1', rect(3, 4), rot], ['F2', rect(3, 4), rot], ['T1', rect(3, 4), rot], ['T2', rect(3, 4), rot],
    ['T3', rect(3, 4), rot], ['GR', rect(3, 3), false], ['PK', PINK, false],
    ['cA', rect(2, 1), true], ['cB', rect(2, 1), true], ['cC', rect(2, 1), true], ['cD', rect(2, 1), true],
    ['s1', rect(1, 2), true], ['s2', rect(1, 2), true],
    ['g1', rect(1, 2), true], ['g2', rect(1, 2), true], ['fl', rect(2, 1), true], ['br', rect(1, 2), true],
    ['d1', rect(1, 2), true], ['d2', rect(1, 2), true],
    ['e1', rect(1, 1), false], ['e2', rect(1, 1), false], ['e3', rect(1, 1), false], ['e4', rect(1, 1), false],
  ]
  for (let k = 1; k <= 6; k++) spec.push([`P${k}`, rect(2, 2), false])
  return spec
}

function placements(shape: Cell[], rot: boolean): number[][] {
  const variants = [shape]
  if (rot) variants.push(shape.map(([x, y]) => [y, x] as Cell))
  const seen = new Map<string, number[]>()
  for (const s of variants) {
    const mw = Math.max(...s.map((c) => c[0])) + 1
    const mh = Math.max(...s.map((c) => c[1])) + 1
    for (let oy = 0; oy <= H - mh; oy++)
      for (let ox = 0; ox <= W - mw; ox++) {
        const p = s.map(([x, y]) => ox + x + W * (oy + y)).sort((a, b) => a - b)
        seen.set(p.join(','), p)
      }
  }
  return [...seen.values()]
}

function neighbours(p: number[]): number[] {
  const s = new Set(p)
  const out = new Set<number>()
  for (const c of p) {
    const x = c % W, y = Math.floor(c / W)
    for (const [dx, dy] of DIRS) {
      const X = x + dx, Y = y + dy
      if (X >= 0 && X < W && Y >= 0 && Y < H && !s.has(X + W * Y)) out.add(X + W * Y)
    }
  }
  return [...out]
}

export type AnnealOptions = {
  seed: number
  iterations: number
  spares?: boolean
  rot?: boolean
  onProgress?: (it: number, bestKj: number, best: Layout) => void
  progressEvery?: number
}

export function anneal(o: AnnealOptions): { kj: number; layout: Layout } {
  const rand = mulberry32(o.seed)
  const randInt = (n: number) => Math.floor(rand() * n)
  const choice = <T,>(a: T[]) => a[randInt(a.length)]
  const spec = buildSpec(!!o.rot)
  const N = spec.length
  const kinds = spec.map(([id]) => kindOf(id, !!o.spares))
  const PL = spec.map(([, shape, r]) => placements(shape, r))
  const blocs = kinds.flatMap((k, i) => (k === 'bloc' ? [i] : []))
  const NB = new Map<number[], number[]>()
  const nbrs = (p: number[]) => {
    let n = NB.get(p)
    if (!n) NB.set(p, (n = neighbours(p)))
    return n
  }
  const grid = new Int32Array(W * H)
  const state: number[][] = new Array(N)
  const put = (p: number[], v: number) => { for (const c of p) grid[c] = v }
  const free = (p: number[]) => p.every((c) => grid[c] < 0)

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

  // Random initial placement, largest items first; retry until everything fits.
  const order = [...Array(N).keys()].sort((a, b) => PL[b][0].length - PL[a][0].length)
  for (;;) {
    grid.fill(-1)
    let ok = true
    for (const i of order) {
      const cand = PL[i].filter(free)
      if (!cand.length) { ok = false; break }
      state[i] = choice(cand)
      put(state[i], i)
    }
    if (ok) break
  }

  const toLayout = (st: number[][]): Layout =>
    st.map((p, i) => ({ id: spec[i][0], cells: p.map((c) => [c % W, Math.floor(c / W)] as Cell) }))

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
      // swap/move: remove two items, re-place them (second may take first's old area)
      const i = randInt(N)
      let j = randInt(N - 1)
      if (j >= i) j++
      const olds: [number[], number[]] = [state[i], state[j]]
      put(state[i], -1)
      put(state[j], -1)
      let ok = true
      const newp = new Map<number, number[]>()
      for (const k of [i, j]) {
        const other = new Set(k === i ? state[j] : state[i])
        let cands = rand() < 0.7 ? PL[k].filter((p) => p.some((c) => other.has(c))) : PL[k]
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
    if (o.onProgress && (it + 1) % every === 0) o.onProgress(it + 1, best * KJ_PER_PAIR, toLayout(bestSt))
  }
  return { kj: best * KJ_PER_PAIR, layout: toLayout(bestSt) }
}
