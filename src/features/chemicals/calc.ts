import type { Recipe } from './recipes'

// Round away float noise (0.1 * 3 = 0.30000000000000004) before comparing or showing amounts.
export const round = (n: number) => Math.round(n * 1e6) / 1e6

/** Runs needed to make at least `target` outputs. 0 for blank, zero, negative or NaN input. */
export function runsFor(target: number, outputPerRun: number): number {
  if (!(target > 0) || !(outputPerRun > 0)) return 0
  return Math.ceil(round(target / outputPerRun))
}

export type PlanRow = { name: string; unit: string; perRun: number; needed: number; onHand: number; short: number }

/** Scaled ingredient amounts for a target output, and the shortfall against what's on hand. */
export function plan(recipe: Recipe, target: number, onHand: Record<string, number>) {
  const runs = runsFor(target, recipe.outputPerRun)
  const rows: PlanRow[] = recipe.ingredients.map((ing) => {
    const needed = round(ing.amount * runs)
    const have = Number.isFinite(onHand[ing.name]) && onHand[ing.name] > 0 ? onHand[ing.name] : 0
    return { name: ing.name, unit: ing.unit, perRun: ing.amount, needed, onHand: have, short: round(Math.max(0, needed - have)) }
  })
  return { runs, made: round(runs * recipe.outputPerRun), rows }
}
