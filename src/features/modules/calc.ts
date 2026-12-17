import { MODULES, SHAPES, type Machine, type ModuleType, type Shape, type Stats, type Target, type Trait } from './data'

export type Slot = { id: number; module: string; count: number; shape: Shape; traits: Trait[]; nodes: number }

const ZERO: Stats = { p: 0, e: 0, q: 0 }
const map = (s: Stats, f: (n: number) => number): Stats => ({ p: f(s.p), e: f(s.e), q: f(s.q) })
const add = (a: Stats, b: Stats): Stats => ({ p: a.p + b.p, e: a.e + b.e, q: a.q + b.q })

export const moduleById = (id: string): ModuleType | undefined => MODULES.find((m) => m.id === id)

/** One module's stats after its shape and traits. Stats truncate toward zero, as the game does. */
export function slotStats(s: Slot): Stats {
  const m = moduleById(s.module)
  if (!m) return ZERO
  const shape = SHAPES.find((x) => x.id === s.shape)?.mult ?? 1
  const base = map(m.stats, (n) => Math.trunc(n * shape))
  const has = (t: Trait) => s.traits.includes(t)
  let mult = 1
  if (has('premium')) mult *= 1.2
  if (has('inferior')) mult *= 0.8
  if (has('overcharged') || has('degrading')) mult *= 2
  let stats = map(base, (n) => Math.trunc(n * mult))
  if (has('learning')) stats = map(base, (n) => (n > 0 ? n * 2 : 0)) // fully trained
  if (has('negative-feedback')) stats = map(stats, (n) => (n > 0 ? Math.trunc(n * 1.25) : n))
  // temporary bonuses are a share of the base stats
  let bonus = 0
  if (has('top-mount')) bonus += 0.2
  if (has('side-mount')) bonus += 0.2
  if (has('receiver')) bonus += 0.1 * s.nodes
  return add(stats, map(base, (n) => Math.trunc(n * bonus)))
}

export const totals = (slots: Slot[]): Stats => slots.reduce((t, s) => add(t, map(slotStats(s), (n) => n * s.count)), ZERO)

/** What reaches the machine after its weighting (e.g. Quality counts at a quarter on the 3D Printer). */
export const effective = (m: Machine, t: Stats): Stats => ({ p: t.p * m.weight.p, e: t.e * m.weight.e, q: t.q * m.weight.q })

/** kJ a night. Each whole step of Efficiency saves 1 kJ, never below 1 (gamertw). AgeWell counts Performance too. */
export function powerUse(m: Machine, t: Stats): number {
  if (m.id === 'agewell') {
    // 1 kJ at the first 1%, then one per 8.33% (gamertw table: 22 / 20 / 18 with 1 / 2 / 3 Efficiency modules)
    const pct = t.e + t.p
    return Math.max(1, m.power - (pct > 0 ? Math.ceil((pct * m.power) / 200) : Math.floor((pct * m.power) / 200)))
  }
  return Math.max(1, m.power - Math.floor((t.e * m.power) / 100))
}

/** Targets are in module % before weighting, as the guides give them. */
export const reached = (t: Stats, target: Target) => t[target.stat] >= target.need

/** How many more of one module type close the gap on a target, or null if that module can't help. */
export function moreNeeded(t: Stats, target: Target, m: ModuleType): number | null {
  const gap = target.need - t[target.stat]
  if (gap <= 0) return 0
  const per = m.stats[target.stat]
  return per > 0 ? Math.ceil(gap / per) : null
}

/** The cheapest way, by count, to reach a target with plain modules: the module needing fewest copies. */
export function bestFor(t: Stats, target: Target, pool: ModuleType[]): { module: ModuleType; count: number }[] {
  return pool
    .map((m) => ({ module: m, count: moreNeeded(t, target, m) }))
    .filter((x): x is { module: ModuleType; count: number } => x.count !== null && x.count > 0)
    .sort((a, b) => a.count - b.count || a.module.value - b.module.value)
}
