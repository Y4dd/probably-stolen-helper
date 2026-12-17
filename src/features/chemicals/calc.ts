import type { Item } from '../inventory/inventory'
import type { Recipe } from './recipes'

// Round away float noise (0.1 * 3 = 0.30000000000000004) before comparing or showing amounts.
export const round = (n: number) => Math.round(n * 1e6) / 1e6

/** Runs needed to make at least `target` outputs. 0 for blank, zero, negative or NaN input. */
export function runsFor(target: number, outputPerRun: number): number {
  if (!(target > 0) || !(outputPerRun > 0)) return 0
  return Math.ceil(round(target / outputPerRun))
}

/** One line of the shopping list: make `count` of a recipe. Stored in "chemicals:list". */
export type ListEntry = { recipeId: string; count: number }

export const isEntry = (e: unknown): e is ListEntry =>
  typeof e === 'object' && e !== null && typeof (e as ListEntry).recipeId === 'string' && typeof (e as ListEntry).count === 'number'

/**
 * The saved list, or one built from the wave-1 single-recipe keys ("chemicals:selected", "chemicals:target"),
 * or an empty list for a new user (the tab offers recipe suggestions instead of a pre-filled example).
 */
export function migrateList(stored: unknown, oldSelected: unknown, oldTarget: unknown, recipes: Recipe[]): ListEntry[] {
  if (Array.isArray(stored)) return stored.filter(isEntry)
  if (typeof oldSelected !== 'string' || !recipes.some((r) => r.id === oldSelected)) return []
  return [{ recipeId: oldSelected, count: typeof oldTarget === 'number' && oldTarget > 0 ? oldTarget : 1 }]
}

/** Inventory quantities by lower-cased, trimmed name, summed across rows (the same item can sit in several places). */
export function inventoryAmounts(items: unknown): Record<string, number> {
  const out: Record<string, number> = {}
  if (!Array.isArray(items)) return out
  for (const it of items as Partial<Item>[]) {
    if (typeof it?.name !== 'string' || !Number.isFinite(it.quantity)) continue
    const key = it.name.trim().toLowerCase()
    out[key] = (out[key] ?? 0) + Math.max(0, it.quantity!)
  }
  return out
}

export type ShopRow = {
  name: string
  unit: string
  needed: number
  /** Matched Inventory quantity (by name, any case), or null when nothing matched. */
  inventory: number | null
  /** True when the user typed their own on-hand amount, which wins over Inventory. */
  overridden: boolean
  onHand: number
  short: number
}

/**
 * Totals every ingredient across all list lines first, then subtracts on hand once
 * (subtracting per recipe would count the same stock twice). Lines whose recipe is gone are skipped.
 * Same name in different units stays as separate rows: we never convert units.
 */
export function shoppingList(
  recipes: Recipe[], list: ListEntry[], inventory: Record<string, number>, overrides: Record<string, number | null>,
): ShopRow[] {
  const totals = new Map<string, { name: string; unit: string; needed: number }>()
  for (const entry of list) {
    const recipe = recipes.find((r) => r.id === entry.recipeId)
    if (!recipe) continue
    const runs = runsFor(entry.count, recipe.outputPerRun)
    for (const ing of recipe.ingredients) {
      const key = `${ing.name.trim().toLowerCase()}\u0000${ing.unit}`
      const row = totals.get(key) ?? { name: ing.name, unit: ing.unit, needed: 0 }
      row.needed = round(row.needed + ing.amount * runs)
      totals.set(key, row)
    }
  }
  return [...totals.values()].filter((t) => t.needed > 0).map((t) => {
    const own = overrides[t.name]
    const overridden = typeof own === 'number' && Number.isFinite(own)
    const inv = inventory[t.name.trim().toLowerCase()]
    const inventoryQty = inv === undefined ? null : inv
    const onHand = Math.max(0, overridden ? own : (inventoryQty ?? 0))
    return { ...t, inventory: inventoryQty, overridden, onHand, short: round(Math.max(0, t.needed - onHand)) }
  })
}

/** Plain-text list of what to buy (and what to make yourself, per `made`), for the clipboard. */
/** `extraBuy` are ready-made lines for the To buy part, e.g. the raw inputs of what you make yourself. */
export function listText(rows: ShopRow[], made: (row: ShopRow) => boolean = () => false, extraBuy: string[] = []): string {
  const short = rows.filter((r) => r.short > 0)
  if (!short.length) return 'Nothing to buy: you have everything.'
  const line = (r: ShopRow) => `- ${r.short} ${r.unit} ${r.name}`
  const buy = [...short.filter((r) => !made(r)).map(line), ...extraBuy]
  const make = short.filter((r) => made(r)).map(line)
  return [...(buy.length ? ['To buy:', ...buy] : []), ...(make.length ? ['To make:', ...make] : [])].join('\n')
}
