// Whole-shop planning: share every module the player owns across their machines, in the order they rank them.
import type { Shop, ShopMachine } from '../../lib/save/apply'
import { MACHINES, type Machine, type Stats } from './data'
import { bayMask, bestLayout, evaluate, orientations, score, type Cell, type Goal, type Layout, type Piece } from './layout'

/** plan: gives and takes modules. keep: left exactly as it is. empty: its modules go to the others. */
export type Mode = 'plan' | 'keep' | 'empty'
/** share: takes turns with the others. max: fills up first. A number: fills first until its goal stat reaches it. */
export type Amount = 'share' | 'max' | number
export type ShopPrefs = { order: string[]; mode: Record<string, Mode>; goal: Record<string, Goal>; amount?: Record<string, Amount> }
export type Move = { piece: Piece; from: string } // from: a machine name, or 'spares'
export type MachinePlan = {
  machine: ShopMachine
  info: Machine | null
  mode: Mode
  goal: Goal
  mask: boolean[][]
  layout: Layout
  before: Stats
  moveIn: Move[] // modules to bring in from elsewhere
  takeOut: Piece[] // modules to take out of this machine
}
export type ShopResult = { plans: MachinePlan[]; unused: Move[] }

type Tagged = Piece & { from: string; fixed?: boolean }
const ZERO: Stats = { p: 0, e: 0, q: 0 }
const nodeKind = (p: Piece) => (p.kind.startsWith('node') ? 'node' : p.kind)

export const machineInfo = (m: ShopMachine) => MACHINES.find((x) => x.id === m.machineId) ?? null
export const defaultGoal = (info: Machine | null): Goal => info?.targets[0]?.stat ?? (info && info.weight.q > 0 ? 'q' : 'p')
/** Machines this helper has no data for can't be planned, so they stay as they are. */
export const modeOf = (m: ShopMachine, prefs: ShopPrefs): Mode => (machineInfo(m) ? (prefs.mode[m.key] ?? 'plan') : 'keep')

/** Ordered machines: the player's ranking first, then any new ones in save order. */
export function ordered(shop: Shop, prefs: ShopPrefs): ShopMachine[] {
  const rank = (m: ShopMachine) => {
    const i = prefs.order.indexOf(m.key)
    return i < 0 ? prefs.order.length + shop.machines.indexOf(m) : i
  }
  return [...shop.machines].sort((a, b) => rank(a) - rank(b))
}

/** The machine's stats with its modules where they sit now. */
export const statsNow = (m: ShopMachine) =>
  evaluate(m.pieces.flatMap((p) => (p.at?.[0] ? [{ piece: { ...p, kind: nodeKind(p) }, copy: 0, cells: p.at[0] }] : []))).total

/** Machines higher in the order pick first from everything that is free. */
export function planShop(shop: Shop, prefs: ShopPrefs, tries = 40): ShopResult {
  const machines = ordered(shop, prefs)
  let n = 0
  const tag = (p: Piece, from: string, fixed?: boolean): Tagged => ({ ...p, kind: nodeKind(p), id: ++n, count: 1, at: undefined, keep: fixed || p.keep, from, fixed })
  // free modules: spares, plus every movable module of machines that plan or are emptied
  let pool: Tagged[] = shop.spares.map((p) => tag(p, 'spares'))
  for (const m of machines)
    if (modeOf(m, prefs) !== 'keep') pool.push(...m.pieces.filter((p) => !(p as Tagged).fixed).map((p) => tag(p, m.name)))

  const plans: MachinePlan[] = machines.map((m) => {
    const info = machineInfo(m)
    const mode = modeOf(m, prefs)
    const goal = prefs.goal[m.key] ?? defaultGoal(info)
    const mask = bayMask(m.stage, info?.bay === 'evaporator')
    const before = statsNow(m)
    if (mode === 'keep') {
      const placed = m.pieces.flatMap((p) => (p.at?.[0] ? [{ piece: { ...p, kind: nodeKind(p) }, copy: 0, cells: p.at[0] }] : []))
      return { machine: m, info, mode, goal, mask, layout: { placed, left: [], total: before }, before, moveIn: [], takeOut: [] }
    }
    // machine-only modules stay in their own machine and are always placed
    const fixed = mode === 'plan' ? m.pieces.filter((p) => (p as Tagged).fixed).map((p) => tag(p, m.name, true)) : []
    const layout = fixed.length ? bestLayout(fixed, mask, goal, info?.weight, tries) : { placed: [], left: [], total: ZERO }
    return { machine: m, info, mode, goal, mask, layout, before, moveIn: [], takeOut: [] }
  })

  const active = plans.filter((pl) => pl.mode === 'plan')
  /** One turn: the machine takes the free module and spot that helps it most. False if nothing helps. */
  const pickOne = (pl: MachinePlan, raiseGoal = false): boolean => {
    const w = pl.info?.weight ?? { p: 1, e: 1, q: 1 }
    const H = pl.mask.length, W = pl.mask[0].length
    const used = pl.mask.map((r) => r.map((ok) => !ok))
    for (const p of pl.layout.placed) for (const [x, y] of p.cells) used[y][x] = true
    const cur = score(pl.layout.total, pl.goal, w)
    let best: { piece: Tagged; cells: Cell[]; s: number } | null = null
    const seen = new Set<string>()
    for (const piece of pool) {
      const sig = JSON.stringify([piece.kind, piece.cells, piece.stats, piece.traits, piece.shape])
      if (seen.has(sig)) continue // identical modules give identical results
      seen.add(sig)
      for (const shape of orientations(piece.cells))
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const cells = shape.map(([cx, cy]) => [cx + x, cy + y] as Cell)
            if (cells.some(([cx, cy]) => cx >= W || cy >= H || used[cy][cx])) continue
            const contact = cells.reduce((n, [cx, cy]) => n + [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => used[cy + dy]?.[cx + dx] ?? true).length, 0)
            // a module already in this machine wins a tie, so the plan asks for as few moves as it can
            const t = evaluate([...pl.layout.placed, { piece, copy: 0, cells }]).total
            if (raiseGoal && t[pl.goal] <= pl.layout.total[pl.goal]) continue // reaching a level only takes what raises that stat
            const s = score(t, pl.goal, w) + contact * 1e-3 + (piece.from === pl.machine.name ? 0.5 : 0)
            if (s > cur + 0.6 && (!best || s > best.s)) best = { piece, cells, s }
          }
    }
    if (!best) return false
    const placed = [...pl.layout.placed, { piece: best.piece, copy: 0, cells: best.cells }]
    pl.layout = { placed, left: [], total: evaluate(placed).total }
    pool = pool.filter((p) => p !== best!.piece)
    return true
  }
  const amount = (pl: MachinePlan) => prefs.amount?.[pl.machine.key] ?? 'share'
  const done = (pl: MachinePlan) => { const a = amount(pl); return typeof a === 'number' && pl.layout.total[pl.goal] >= a }
  // machines set to max out or to reach a level fill first, in rank order
  for (const pl of active) if (amount(pl) !== 'share') while (!done(pl) && pickOne(pl, amount(pl) !== 'max'));
  // the rest take turns, which spreads modules out instead of letting the first machine take everything
  // a machine with a level it couldn't reach still joins the turns for the rest
  const sharing = active.filter((pl) => amount(pl) === 'share' || !done(pl))
  for (let progress = true; progress; ) {
    progress = false
    for (const pl of sharing) if (pickOne(pl)) progress = true
  }
  // then tidy each machine's arrangement with the full search, keeping it only if every module still fits and it scores no worse
  for (const pl of active) {
    const pieces = pl.layout.placed.map((p) => p.piece)
    if (!pieces.length) continue
    const w = pl.info?.weight ?? { p: 1, e: 1, q: 1 }
    const tidy = bestLayout(pieces.map((p) => ({ ...p, keep: true })), pl.mask, pl.goal, w, tries)
    if (tidy.placed.length === pieces.length && score(tidy.total, pl.goal, w) >= score(pl.layout.total, pl.goal, w)) pl.layout = { ...tidy, left: [] }
    pl.moveIn = pl.layout.placed.map((p) => p.piece as Tagged).filter((p) => p.from !== pl.machine.name).map((p) => ({ piece: p, from: p.from }))
  }
  // a machine's own modules that went to another machine, or are left unused, come out of it
  for (const pl of plans) {
    if (pl.mode === 'keep') continue
    pl.takeOut = [...pool.filter((p) => p.from === pl.machine.name), ...plans.flatMap((o) => (o === pl ? [] : o.moveIn.filter((mv) => mv.from === pl.machine.name).map((mv) => mv.piece)))]
  }
  return { plans, unused: pool.map((p) => ({ piece: p, from: p.from })) }
}
