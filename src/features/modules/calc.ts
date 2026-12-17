import { MODULES, type Machine, type ModuleType, type Stats, type Target } from './data'

export const moduleById = (id: string): ModuleType | undefined => MODULES.find((m) => m.id === id)

/** What reaches the machine after its weighting (e.g. Quality counts at a quarter on the 3D Printer). */
export const effective = (m: Machine, t: Stats): Stats => ({ p: t.p * m.weight.p, e: t.e * m.weight.e, q: t.q * m.weight.q })

/** kJ a night. Each whole step of Efficiency saves 1 kJ, never below 1 (gamertw). AgeWell counts Performance too. */
export function powerUse(m: Machine, t: Stats): number {
  if (m.id === 'agewell') {
    // 1 kJ at the first 1%, then one per 8.33% (gamertw table: 22 / 20 / 18 with 1 / 2 / 3 Efficiency modules)
    const pct = t.e + t.p
    return Math.max(1, m.power - (pct > 0 ? Math.ceil((pct * m.power) / 200) : Math.floor((pct * m.power) / 200)))
  }
  // truncates toward zero both ways: saves show 4 kJ at -55% drawing 6 and 8 kJ at -45% drawing 11 (machinery_drawn_power)
  return Math.max(1, m.power - Math.trunc((t.e * m.power) / 100))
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
