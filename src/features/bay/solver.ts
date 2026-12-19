// Simulated annealing over any bay size and item list (TypeScript port of solver/sa.py, generalized).
// Maximizes distinct (PowerBloc, target) side-adjacent pairs; scoring rules are in model.ts (scoreBay), which the
// solver's own incremental score must match (solver.test.ts checks it).
// Starts from the current layout, so the result is never worse than what the user has. Every item may rotate;
// locked items stay put. After the search, moved items go back home wherever that keeps the score, so the user
// has fewer parts to move.
import { CATALOG, dims, fedKj, firstFree, fromCatalog, kjPerBloc, needWeight, scoreBay, shapeCells, type Bay, type BayItem, type Goal, type Rot } from './model'

type Placement = { cells: Int32Array; nb: Int32Array; x: number; y: number; rot: Rot }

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

// Every distinct position of an item on a W x H grid over four quarter turns, with the cells just outside it.
// Items with the same shape get the same list in the same order, so a placement index means the same spot for both.
function placements(it: BayItem, W: number, H: number): Placement[] {
  const seen = new Map<string, Placement>()
  for (const rot of [0, 1, 2, 3] as Rot[]) {
    const shape = shapeCells({ ...it, rot })
    const d = dims({ ...it, rot })
    for (let y = 0; y <= H - d.h; y++)
      for (let x = 0; x <= W - d.w; x++) {
        const cells = Int32Array.from(shape.map(([cx, cy]) => x + cx + W * (y + cy))).sort()
        const key = cells.join(',')
        if (seen.has(key)) continue
        const own = new Set(cells), nb = new Set<number>()
        for (const c of cells) {
          const cx = c % W, cy = (c / W) | 0
          for (const [dx, dy] of DIRS) {
            const X = cx + dx, Y = cy + dy
            if (X >= 0 && X < W && Y >= 0 && Y < H && !own.has(X + W * Y)) nb.add(X + W * Y)
          }
        }
        seen.set(key, { cells, nb: Int32Array.from(nb), x, y, rot })
      }
  }
  return [...seen.values()]
}

export const EFFORT = { quick: 1_000_000, normal: 3_000_000, thorough: 10_000_000 } as const
/** Searches run side by side (one Web Worker each); the best of them wins. */
export const SEARCHES = 4

export type AnnealResult = { kj: number; value: number; items: BayItem[]; moved: number }
export type AnnealOptions = {
  bay: Bay // must be a valid layout (no overlaps, in bounds)
  seed: number
  iterations: number
  goal?: Goal // default 'machines'
  /** Called every progressEvery iterations; best() builds the best layout so far, so call it only when it is needed. */
  onProgress?: (it: number, value: number, best: () => AnnealResult) => void
  progressEvery?: number
  /** Keep machines of a category in one bay: each that sits outside its category's main bay costs weight points. */
  groups?: Groups
}

/** of: category index per item (-1 = none); bayOfCol: which bay each board column belongs to. */
export type Groups = { of: Int32Array; bayOfCol: Int32Array; bays: number; weight: number }

/** Machines outside their category's main bay, summed over categories (bay = the bay of the item's left column). */
export function groupCost(items: BayItem[], g: Groups): number {
  const cnt = new Map<number, number[]>()
  items.forEach((it, i) => {
    const c = g.of[i]
    if (c < 0) return
    const row = cnt.get(c) ?? new Array<number>(g.bays).fill(0)
    row[g.bayOfCol[it.x]]++
    cnt.set(c, row)
  })
  let cost = 0
  for (const row of cnt.values()) cost += row.reduce((a, b) => a + b, 0) - Math.max(...row)
  return cost
}

export function anneal(o: AnnealOptions): AnnealResult {
  const { w: W, h: H, items } = o.bay
  const goal = o.goal ?? 'machines'
  const N = items.length
  const isBloc = Uint8Array.from(items, (it) => +(it.kind === 'bloc'))
  const isTgt = Uint8Array.from(items, (it) => +(it.kind === 'target'))
  const blocs = items.flatMap((_, i) => (isBloc[i] ? [i] : []))
  const tgts = items.flatMap((_, i) => (isTgt[i] ? [i] : []))
  const free_ = items.flatMap((it, i) => (it.locked ? [] : [i])) // items the search may move
  const M = free_.length
  if (M < 1 || N < 2 || !blocs.length || !tgts.length) { const s = scoreBay(o.bay, goal); return { kj: s.kj, value: s.value, items, moved: 0 } }

  const rand = mulberry32(o.seed)
  const randInt = (n: number) => (rand() * n) | 0
  const PL = items.map((it) => placements(it, W, H))
  // byCell[i][c]: item i's placements that cover cell c, for "land on the other item's old spot" in a swap
  const byCell = PL.map((list) => {
    const bc: number[][] = Array.from({ length: W * H }, () => [])
    list.forEach((p, pi) => { for (const c of p.cells) bc[c].push(pi) })
    return bc.map((a) => Int32Array.from(a))
  })

  const grid = new Int32Array(W * H).fill(-1)
  const st = new Int32Array(N) // placement index per item
  const put = (i: number, v: number) => {
    const c = PL[i][st[i]].cells
    for (let k = 0; k < c.length; k++) grid[c[k]] = v
    if (gOn && G!.of[i] >= 0) regroup(i, v >= 0 ? 1 : -1)
  }
  // grouping: cnt[cat * bays + bay] machines of a category per bay; its cost is the ones outside its fullest bay
  const G = o.groups
  const GB = G?.bays ?? 1
  const members = new Int32Array(64), cnt = new Int32Array(64 * GB)
  if (G) items.forEach((_, i) => { if (G.of[i] >= 0) members[G.of[i]]++ })
  let gOn = false, gCost = 0
  const catCost = (c: number) => { let m = 0; for (let b = 0; b < GB; b++) m = Math.max(m, cnt[c * GB + b]); return members[c] - m }
  const regroup = (i: number, d: number) => {
    const c = G!.of[i], before = catCost(c)
    cnt[c * GB + G!.bayOfCol[PL[i][st[i]].cells[0] % W]] += d
    const delta = catCost(c) - before
    gCost += delta
    total -= delta * G!.weight
  }
  // (re)count from the current placements and fold the cost into total
  const groupStart = () => {
    if (!G) return
    gOn = false
    total += gCost * G.weight
    gCost = 0
    cnt.fill(0)
    for (let i = 0; i < N; i++) if (G.of[i] >= 0) cnt[G.of[i] * GB + G.bayOfCol[PL[i][st[i]].cells[0] % W]]++
    for (let c = 0; c < 64; c++) if (members[c]) gCost += catCost(c)
    total -= gCost * G.weight
    gOn = true
  }
  const fits = (cells: Int32Array) => { for (let k = 0; k < cells.length; k++) if (grid[cells[k]] >= 0) return false; return true }
  items.forEach((it, i) => {
    const key = shapeCells(it).map(([cx, cy]) => it.x + cx + W * (it.y + cy)).sort((a, b) => a - b).join(',')
    const pi = PL[i].findIndex((q) => q.cells.join(',') === key)
    if (pi < 0) throw new Error(`item ${it.name} is outside the bay`)
    st[i] = pi
    put(i, i)
  })
  const home = st.slice()

  // Incremental score, same rule as bayValue: every pair counts 1, and a pair covering a machine's need counts
  // needWeight more with the 'machines' goal. adj[b * N + t] = 1 when bloc b touches target t.
  const per = kjPerBloc(o.bay)
  const cap = Int32Array.from(items, (it) => (it.need ? Math.ceil(it.need / per) : 0))
  const WN = Int32Array.from(items, (it) => (goal === 'machines' ? needWeight(it) : 0))
  const adj = new Uint8Array(N * N), hits = new Int32Array(N)
  let total = 0, pairs = 0
  const setPair = (b: number, t: number, v: number) => {
    const k = b * N + t
    if (adj[k] === v) return
    adj[k] = v
    if (v) { total++; pairs++; if (hits[t]++ < cap[t]) total += WN[t] }
    else { total--; pairs--; if (--hits[t] < cap[t]) total -= WN[t] }
  }
  const mark = new Int32Array(N)
  let stamp = 0
  // re-derive every pair item m is part of, from what touches it now
  const rescan = (m: number) => {
    if (!isBloc[m] && !isTgt[m]) return
    stamp++
    const nb = PL[m][st[m]].nb
    for (let k = 0; k < nb.length; k++) { const g = grid[nb[k]]; if (g >= 0) mark[g] = stamp }
    if (isBloc[m]) for (const t of tgts) setPair(m, t, +(mark[t] === stamp))
    else for (const b of blocs) setPair(b, m, +(mark[b] === stamp))
  }
  for (const b of blocs) rescan(b)
  groupStart()

  const result = (s: Int32Array): AnnealResult => {
    let moved = 0
    const out = items.map((it, i) => {
      if (s[i] === home[i]) return it
      moved++
      const p = PL[i][s[i]]
      return { ...it, x: p.x, y: p.y, rot: p.rot }
    })
    const sc = scoreBay({ ...o.bay, items: out }, goal)
    return { kj: sc.kj, value: sc.value - (G ? groupCost(out, G) * G.weight : 0), items: out, moved }
  }

  let cur = total, best = cur, bestSt = st.slice()
  // Tuned on two dense 11 x 14 bays (the example and a real save): hotter starts wasted most of the run.
  const T0 = 0.7, T1 = 0.1, lnR = Math.log(T1 / T0), every = o.progressEvery ?? 10000
  const accept = (T: number) => total >= cur || rand() < Math.exp((total - cur) / T)
  for (let it = 0; it < o.iterations; it++) {
    const T = T0 * Math.exp(lnR * (it / o.iterations))
    if (M === 1 || rand() < 0.6) {
      // move one item to a random free placement
      const i = free_[randInt(M)]
      const pi = randInt(PL[i].length), old = st[i]
      put(i, -1)
      if (!fits(PL[i][pi].cells)) { put(i, i); continue }
      st[i] = pi; put(i, i); rescan(i)
      if (accept(T)) cur = total
      else { put(i, -1); st[i] = old; put(i, i); rescan(i) }
    } else {
      // swap/move: lift two items, re-place them (each likely onto the other's old area)
      const i = free_[randInt(M)]
      let j = free_[randInt(M - 1)]
      if (j === i) j = free_[M - 1]
      const oi = st[i], oj = st[j]
      const ci = PL[i][oi].cells, cj = PL[j][oj].cells
      put(i, -1); put(j, -1)
      let placed = 0
      for (let s = 0; s < 2; s++) {
        const k = s ? j : i, other = s ? ci : cj
        let pi = randInt(PL[k].length)
        if (rand() < 0.7) {
          const list = byCell[k][other[randInt(other.length)]]
          if (list.length) pi = list[randInt(list.length)]
        }
        if (!fits(PL[k][pi].cells)) break
        st[k] = pi; put(k, k); placed++
      }
      if (placed < 2) {
        if (placed) put(i, -1)
        st[i] = oi; st[j] = oj; put(i, i); put(j, j)
        continue
      }
      rescan(i); rescan(j)
      if (accept(T)) cur = total
      else { put(i, -1); put(j, -1); st[i] = oi; st[j] = oj; put(i, i); put(j, j); rescan(i); rescan(j) }
    }
    if (cur > best) { best = cur; bestSt = st.slice() }
    if (o.onProgress && (it + 1) % every === 0) o.onProgress(it + 1, best, () => result(bestSt))
  }

  // Fewer moves for the same score: send moved items back home where the score holds, or trade places with a
  // twin (same shape, kind and draw) that sits on its home. In between, moved items wander among spots that keep
  // the score, so one blocking another's home can step aside.
  gOn = false
  grid.fill(-1)
  st.set(bestSt)
  for (let i = 0; i < N; i++) put(i, i)
  for (const b of blocs) rescan(b)
  groupStart()
  // twins share a category too, so trading their places leaves the grouping count as it is
  const twin = items.map((it, i) => `${it.kind}|${it.need ?? 0}|${it.w}x${it.h}|${JSON.stringify(it.cells ?? null)}|${G?.of[i] ?? -1}`)
  const goHome = () => {
    for (let changed = true; changed;) {
      changed = false
      for (const i of free_) {
        if (st[i] === home[i]) continue
        const j = free_.find((k) => k !== i && st[k] === home[i] && twin[k] === twin[i])
        if (j !== undefined) { const g = gOn; gOn = false; st[j] = st[i]; st[i] = home[i]; put(i, i); put(j, j); gOn = g; rescan(i); rescan(j); changed = true; continue }
        const old = st[i]
        put(i, -1)
        if (!fits(PL[i][home[i]].cells)) { put(i, i); continue }
        st[i] = home[i]; put(i, i); rescan(i)
        if (total >= best) { changed = true; continue }
        put(i, -1); st[i] = old; put(i, i); rescan(i)
      }
    }
  }
  goHome()
  const away = () => free_.filter((i) => st[i] !== home[i])
  let moved = away()
  for (let round = 0; round < 20 && moved.length; round++) {
    for (let k = 0; k < 2000; k++) {
      const i = moved[randInt(moved.length)]
      if (st[i] === home[i]) continue // wandered home this round
      const pi = randInt(PL[i].length), old = st[i]
      put(i, -1)
      if (!fits(PL[i][pi].cells)) { put(i, i); continue }
      st[i] = pi; put(i, i); rescan(i)
      if (total < best) { put(i, -1); st[i] = old; put(i, i); rescan(i) }
    }
    goHome()
    moved = away()
  }
  return result(st)
}

/** The best of several results: highest score, then fewest moves. */
export const better = (a: AnnealResult, b: AnnealResult) => (b.value > a.value || (b.value === a.value && b.moved < a.moved) ? b : a)

export type Suggestion = { text: string; items: BayItem[]; kj: number; gainKj: number; gainFed: number }
/** Gains below this many kJ a night aren't worth a change: two more PowerBloc sides. */
export const noticeableKj = (bay: Pick<Bay, 'psu'>) => 2 * kjPerBloc(bay)

/**
 * What-ifs: add a PowerBloc or an Energy Cell, or take out one of each kind of item that takes no charge.
 * Each starts from the arranged layout and is arranged again, so a gain comes from the change, not from rearranging.
 */
export function suggest(bay: Bay, seed: number, iterations: number, goal: Goal = 'machines'): { base: { kj: number; items: BayItem[] }; list: Suggestion[] } {
  const base = anneal({ bay, seed, iterations, goal })
  const fed0 = fedKj({ ...bay, items: base.items }).fed
  const tries: { text: string; items: BayItem[] }[] = []
  for (const id of ['powerbloc', 'energy-cell']) {
    const c = CATALOG.find((k) => k.catalogId === id)!
    const spot = firstFree({ ...bay, items: base.items }, fromCatalog(c))
    if (spot) tries.push({ text: id === 'powerbloc' ? 'Add a PowerBloc' : 'Add an Energy Cell', items: [...base.items, spot] })
  }
  const seen = new Set<string>()
  for (const it of base.items) {
    if (it.kind !== 'other' || seen.has(it.catalogId)) continue
    seen.add(it.catalogId)
    tries.push({ text: `Take out ${it.name}`, items: base.items.filter((x) => x !== it) })
  }
  const list = tries.flatMap((t) => {
    const r = anneal({ bay: { ...bay, items: t.items }, seed, iterations: Math.ceil(iterations / 3), goal })
    const gainKj = r.kj - base.kj, gainFed = fedKj({ ...bay, items: r.items }).fed - fed0
    return gainFed > 0 || gainKj >= noticeableKj(bay) ? [{ text: t.text, items: r.items, kj: r.kj, gainKj, gainFed }] : []
  })
  return { base, list: list.sort((a, b) => b.gainFed - a.gainFed || b.gainKj - a.gainKj).slice(0, 4) }
}
